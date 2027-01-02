export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      admin_counter_resets: {
        Row: {
          admin_code: string;
          created_at: string;
          id: string;
        };
        Insert: {
          admin_code: string;
          created_at?: string;
          id?: string;
        };
        Update: {
          admin_code?: string;
          created_at?: string;
          id?: string;
        };
        Relationships: [];
      };
      access_codes: {
        Row: {
          account_email: string | null;
          account_phone: string | null;
          active: boolean;
          auth_user_id: string | null;
          allowed_roles: string[];
          available: boolean;
          code: string;
          created_at: string;
          daily_late_pickups: number;
          daily_late_pickups_day: string | null;
          is_suspended_until: string | null;
          suspension_available_before: boolean | null;
          customer_profile_photo_path: string | null;
          ceo_profile_photo_path: string | null;
          driver_birth_date: string | null;
          driver_affiliation: string;
          driver_emergency_name: string | null;
          driver_emergency_phone: string | null;
          driver_identity_document_path: string | null;
          driver_identity_expires_at: string | null;
          driver_identity_number: string | null;
          driver_identity_type: string | null;
          driver_legal_name: string | null;
          driver_license_category: string | null;
          driver_license_document_path: string | null;
          driver_license_expires_at: string | null;
          driver_license_number: string | null;
          driver_nationality: string | null;
          driver_phone: string | null;
          driver_profile_photo_path: string | null;
          driver_payment_frequency: string;
          driver_payment_method: string;
          driver_payment_other_label: string | null;
          driver_vehicle_registration: string | null;
          driver_vehicle_model: string | null;
          driver_vehicle_type: string | null;
          driver_vehicle_color: string | null;
          name: string;
          linked_driver_code: string | null;
          linked_restaurant_code: string | null;
          postal_address: string | null;
          restaurant_id: string | null;
          business_category: string | null;
          business_specialty: string | null;
          business_name: string | null;
          manager_name: string | null;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          account_email?: string | null;
          account_phone?: string | null;
          active?: boolean;
          auth_user_id?: string | null;
          allowed_roles?: string[];
          available?: boolean;
          code: string;
          created_at?: string;
          daily_late_pickups?: number;
          daily_late_pickups_day?: string | null;
          is_suspended_until?: string | null;
          suspension_available_before?: boolean | null;
          customer_profile_photo_path?: string | null;
          ceo_profile_photo_path?: string | null;
          driver_birth_date?: string | null;
          driver_affiliation?: string;
          driver_emergency_name?: string | null;
          driver_emergency_phone?: string | null;
          driver_identity_document_path?: string | null;
          driver_identity_expires_at?: string | null;
          driver_identity_number?: string | null;
          driver_identity_type?: string | null;
          driver_legal_name?: string | null;
          driver_license_category?: string | null;
          driver_license_document_path?: string | null;
          driver_license_expires_at?: string | null;
          driver_license_number?: string | null;
          driver_nationality?: string | null;
          driver_phone?: string | null;
          driver_profile_photo_path?: string | null;
          driver_payment_frequency?: string;
          driver_payment_method?: string;
          driver_payment_other_label?: string | null;
          driver_vehicle_registration?: string | null;
          driver_vehicle_model?: string | null;
          driver_vehicle_type?: string | null;
          driver_vehicle_color?: string | null;
          name: string;
          linked_driver_code?: string | null;
          linked_restaurant_code?: string | null;
          postal_address?: string | null;
          restaurant_id?: string | null;
          business_category?: string | null;
          business_specialty?: string | null;
          business_name?: string | null;
          manager_name?: string | null;
          role: string;
        };
        Update: {
          account_email?: string | null;
          account_phone?: string | null;
          active?: boolean;
          auth_user_id?: string | null;
          allowed_roles?: string[];
          available?: boolean;
          code?: string;
          created_at?: string;
          daily_late_pickups?: number;
          daily_late_pickups_day?: string | null;
          is_suspended_until?: string | null;
          suspension_available_before?: boolean | null;
          customer_profile_photo_path?: string | null;
          ceo_profile_photo_path?: string | null;
          driver_birth_date?: string | null;
          driver_affiliation?: string;
          driver_emergency_name?: string | null;
          driver_emergency_phone?: string | null;
          driver_identity_document_path?: string | null;
          driver_identity_expires_at?: string | null;
          driver_identity_number?: string | null;
          driver_identity_type?: string | null;
          driver_legal_name?: string | null;
          driver_license_category?: string | null;
          driver_license_document_path?: string | null;
          driver_license_expires_at?: string | null;
          driver_license_number?: string | null;
          driver_nationality?: string | null;
          driver_phone?: string | null;
          driver_profile_photo_path?: string | null;
          driver_payment_frequency?: string;
          driver_payment_method?: string;
          driver_payment_other_label?: string | null;
          driver_vehicle_registration?: string | null;
          driver_vehicle_model?: string | null;
          driver_vehicle_type?: string | null;
          driver_vehicle_color?: string | null;
          name?: string;
          linked_driver_code?: string | null;
          linked_restaurant_code?: string | null;
          postal_address?: string | null;
          restaurant_id?: string | null;
          business_category?: string | null;
          business_specialty?: string | null;
          business_name?: string | null;
          manager_name?: string | null;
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
      customer_delivery_locations: {
        Row: {
          address: string;
          client_code: string;
          lat: number | null;
          lng: number | null;
          updated_at: string;
        };
        Insert: {
          address?: string;
          client_code: string;
          lat?: number | null;
          lng?: number | null;
          updated_at?: string;
        };
        Update: {
          address?: string;
          client_code?: string;
          lat?: number | null;
          lng?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_delivery_locations_client_code_fkey";
            columns: ["client_code"];
            isOneToOne: true;
            referencedRelation: "access_codes";
            referencedColumns: ["code"];
          },
        ];
      };
      order_driver_locations: {
        Row: {
          captured_at: string;
          id: number;
          lat: number;
          lng: number;
          order_id: string;
        };
        Insert: {
          captured_at?: string;
          id?: number;
          lat: number;
          lng: number;
          order_id: string;
        };
        Update: {
          captured_at?: string;
          id?: number;
          lat?: number;
          lng?: number;
          order_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_driver_locations_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_order_events: {
        Row: {
          client_name: string;
          client_code: string | null;
          created_at: string;
          driver_code: string | null;
          event_type: string;
          id: number;
          kind: string;
          order_id: string;
          order_ref: string;
          payment_status: string | null;
          previous_payment_status: string | null;
          previous_restaurant_status: string | null;
          previous_status: string | null;
          restaurant_id: string | null;
          restaurant_status: string | null;
          status: string;
        };
        Insert: {
          client_name: string;
          client_code?: string | null;
          created_at?: string;
          driver_code?: string | null;
          event_type: string;
          id?: number;
          kind: string;
          order_id: string;
          order_ref: string;
          payment_status?: string | null;
          previous_payment_status?: string | null;
          previous_restaurant_status?: string | null;
          previous_status?: string | null;
          restaurant_id?: string | null;
          restaurant_status?: string | null;
          status: string;
        };
        Update: {
          client_name?: string;
          client_code?: string | null;
          created_at?: string;
          driver_code?: string | null;
          event_type?: "accepted" | "driver_assigned" | "picked_up" | "delivered" | "cancelled";
          id?: number;
          kind?: string;
          order_id?: string;
          order_ref?: string;
          payment_status?: string | null;
          previous_payment_status?: string | null;
          previous_restaurant_status?: string | null;
          previous_status?: string | null;
          restaurant_id?: string | null;
          restaurant_status?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_order_events_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_stock_events: {
        Row: {
          created_at: string;
          depot_id: string;
          event_type: string;
          id: number;
          previous_quantity: number | null;
          product_id: string;
          quantity: number;
        };
        Insert: {
          created_at?: string;
          depot_id: string;
          event_type: string;
          id?: number;
          previous_quantity?: number | null;
          product_id: string;
          quantity: number;
        };
        Update: {
          created_at?: string;
          depot_id?: string;
          event_type?: string;
          id?: number;
          previous_quantity?: number | null;
          product_id?: string;
          quantity?: number;
        };
        Relationships: [];
      };
      access_code_counters: {
        Row: {
          code_year: number;
          last_number: number;
        };
        Insert: {
          code_year: number;
          last_number: number;
        };
        Update: {
          code_year?: number;
          last_number?: number;
        };
        Relationships: [];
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
      delivery_settings: {
        Row: {
          driver_share_percent: number;
          id: string;
          updated_at: string;
        };
        Insert: {
          driver_share_percent?: number;
          id: string;
          updated_at?: string;
        };
        Update: {
          driver_share_percent?: number;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      delivery_zone_rates: {
        Row: {
          accessibility_surcharge: number;
          active: boolean;
          base_fee: number;
          created_at: string;
          id: string;
          included_distance_km: number;
          night_surcharge: number;
          per_km_fee: number;
          quartier: string;
          updated_at: string;
          zone: string;
        };
        Insert: {
          accessibility_surcharge?: number;
          active?: boolean;
          base_fee?: number;
          created_at?: string;
          id?: string;
          included_distance_km?: number;
          night_surcharge?: number;
          per_km_fee?: number;
          quartier: string;
          updated_at?: string;
          zone: string;
        };
        Update: {
          accessibility_surcharge?: number;
          active?: boolean;
          base_fee?: number;
          created_at?: string;
          id?: string;
          included_distance_km?: number;
          night_surcharge?: number;
          per_km_fee?: number;
          quartier?: string;
          updated_at?: string;
          zone?: string;
        };
        Relationships: [];
      };
      driver_payouts: {
        Row: {
          amount: number;
          driver_code: string;
          frequency: string;
          id: string;
          note: string | null;
          paid_at: string;
          paid_by: string;
          payment_method: string;
          period_end: string;
          period_label: string | null;
          period_start: string;
          reference: string | null;
          wallet_adjustment_id: string;
        };
        Insert: {
          amount: number;
          driver_code: string;
          frequency: string;
          id?: string;
          note?: string | null;
          paid_at?: string;
          paid_by?: string;
          payment_method: string;
          period_end: string;
          period_label?: string | null;
          period_start: string;
          reference?: string | null;
          wallet_adjustment_id: string;
        };
        Update: {
          amount?: number;
          driver_code?: string;
          frequency?: string;
          id?: string;
          note?: string | null;
          paid_at?: string;
          paid_by?: string;
          payment_method?: string;
          period_end?: string;
          period_label?: string | null;
          period_start?: string;
          reference?: string | null;
          wallet_adjustment_id?: string;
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
          target_driver_code: string | null;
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
          target_driver_code?: string | null;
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
          target_driver_code?: string | null;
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
      driver_live_locations: {
        Row: {
          driver_code: string;
          lat: number;
          lng: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          driver_code: string;
          lat: number;
          lng: number;
          updated_at?: string;
        };
        Update: {
          driver_code?: string;
          lat?: number;
          lng?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "driver_live_locations_driver_code_fkey";
            columns: ["driver_code"];
            isOneToOne: true;
            referencedRelation: "access_codes";
            referencedColumns: ["code"];
          },
        ];
      };
      account_push_queue: {
        Row: {
          attempts: number;
          body: string;
          created_at: string;
          data: Json;
          delivered_at: string | null;
          event_id: string;
          event_source: string;
          id: string;
          last_error: string | null;
          lease_until: string | null;
          next_attempt_at: string;
          owner_code: string;
          title: string;
          token: string;
        };
        Insert: {
          attempts?: number;
          body: string;
          created_at?: string;
          data?: Json;
          delivered_at?: string | null;
          event_id: string;
          event_source: string;
          id?: string;
          last_error?: string | null;
          lease_until?: string | null;
          next_attempt_at?: string;
          owner_code: string;
          title: string;
          token: string;
        };
        Update: {
          attempts?: number;
          body?: string;
          created_at?: string;
          data?: Json;
          delivered_at?: string | null;
          event_id?: string;
          event_source?: string;
          id?: string;
          last_error?: string | null;
          lease_until?: string | null;
          next_attempt_at?: string;
          owner_code?: string;
          title?: string;
          token?: string;
        };
        Relationships: [];
      };
      admin_signup_events: {
        Row: {
          auth_user_id: string;
          created_at: string;
          display_name: string;
          email: string | null;
          id: number;
          phone: string | null;
        };
        Insert: {
          auth_user_id: string;
          created_at?: string;
          display_name: string;
          email?: string | null;
          id?: number;
          phone?: string | null;
        };
        Update: {
          auth_user_id?: string;
          created_at?: string;
          display_name?: string;
          email?: string | null;
          id?: number;
          phone?: string | null;
        };
        Relationships: [];
      };
      notification_read_state: {
        Row: {
          order_event_id: number;
          owner_code: string;
          signup_event_id: number;
          stock_event_id: number;
          updated_at: string;
        };
        Insert: {
          order_event_id?: number;
          owner_code: string;
          signup_event_id?: number;
          stock_event_id?: number;
          updated_at?: string;
        };
        Update: {
          order_event_id?: number;
          owner_code?: string;
          signup_event_id?: number;
          stock_event_id?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      app_user_presence: {
        Row: {
          last_seen_at: string;
          role: string;
          session_id: string;
          user_code: string;
        };
        Insert: {
          last_seen_at?: string;
          role: string;
          session_id: string;
          user_code: string;
        };
        Update: {
          last_seen_at?: string;
          role?: string;
          session_id?: string;
          user_code?: string;
        };
        Relationships: [];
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
      menu_import_drafts: {
        Row: {
          created_at: string;
          created_by_code: string;
          expires_at: string;
          id: string;
          menu_json: Json;
          published_result: Json | null;
          restaurant_id: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by_code: string;
          expires_at?: string;
          id?: string;
          menu_json: Json;
          published_result?: Json | null;
          restaurant_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by_code?: string;
          expires_at?: string;
          id?: string;
          menu_json?: Json;
          published_result?: Json | null;
          restaurant_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menu_import_drafts_restaurant_id_fkey";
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
      order_history_actions: {
        Row: {
          access_code: string;
          action: string;
          order_id: string;
          updated_at: string;
        };
        Insert: {
          access_code: string;
          action: string;
          order_id: string;
          updated_at?: string;
        };
        Update: {
          access_code?: string;
          action?: string;
          order_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_history_actions_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_history_action_events: {
        Row: {
          action: string;
          actor_code: string;
          created_at: string;
          id: string;
          order_id: string;
          target_code: string;
        };
        Insert: {
          action: string;
          actor_code: string;
          created_at?: string;
          id?: string;
          order_id: string;
          target_code: string;
        };
        Update: {
          action?: string;
          actor_code?: string;
          created_at?: string;
          id?: string;
          order_id?: string;
          target_code?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_history_action_events_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      restaurant_reviews: {
        Row: {
          client_code: string;
          created_at: string;
          dish_id: string | null;
          id: string;
          order_id: string;
          rating: number;
          restaurant_id: string;
          review: string | null;
        };
        Insert: {
          client_code: string;
          created_at?: string;
          dish_id?: string | null;
          id?: string;
          order_id: string;
          rating: number;
          restaurant_id: string;
          review?: string | null;
        };
        Update: {
          client_code?: string;
          created_at?: string;
          dish_id?: string | null;
          id?: string;
          order_id?: string;
          rating?: number;
          restaurant_id?: string;
          review?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "restaurant_reviews_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "restaurant_reviews_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "restaurant_reviews_dish_id_fkey";
            columns: ["dish_id"];
            isOneToOne: false;
            referencedRelation: "plats";
            referencedColumns: ["id"];
          },
        ];
      };
      restaurant_dish_likes: {
        Row: {
          client_code: string;
          created_at: string;
          dish_id: string;
        };
        Insert: {
          client_code: string;
          created_at?: string;
          dish_id: string;
        };
        Update: {
          client_code?: string;
          created_at?: string;
          dish_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "restaurant_dish_likes_client_code_fkey";
            columns: ["client_code"];
            isOneToOne: false;
            referencedRelation: "access_codes";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "restaurant_dish_likes_dish_id_fkey";
            columns: ["dish_id"];
            isOneToOne: false;
            referencedRelation: "plats";
            referencedColumns: ["id"];
          },
        ];
      };
      external_webhook_outbox: {
        Row: {
          attempts: number;
          created_at: string;
          dead_letter_at: string | null;
          delivered_at: string | null;
          driver_name: string | null;
          driver_phone: string | null;
          event_type: "accepted" | "driver_assigned" | "picked_up" | "delivered" | "cancelled";
          external_order_ref: string;
          id: string;
          last_error: string | null;
          lease_until: string | null;
          next_attempt_at: string;
          order_id: string;
          restaurant_id: string;
          status: string;
        };
        Insert: {
          attempts?: number;
          created_at?: string;
          dead_letter_at?: string | null;
          delivered_at?: string | null;
          driver_name?: string | null;
          driver_phone?: string | null;
          event_type: "accepted" | "driver_assigned" | "picked_up" | "delivered" | "cancelled";
          external_order_ref: string;
          id?: string;
          last_error?: string | null;
          lease_until?: string | null;
          next_attempt_at?: string;
          order_id: string;
          restaurant_id: string;
          status: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          dead_letter_at?: string | null;
          delivered_at?: string | null;
          driver_name?: string | null;
          driver_phone?: string | null;
          event_type?: "accepted" | "driver_assigned" | "picked_up" | "delivered" | "cancelled";
          external_order_ref?: string;
          id?: string;
          last_error?: string | null;
          lease_until?: string | null;
          next_attempt_at?: string;
          order_id?: string;
          restaurant_id?: string;
          status?: string;
        };
        Relationships: [
          { foreignKeyName: "external_webhook_outbox_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
          { foreignKeyName: "external_webhook_outbox_restaurant_id_fkey"; columns: ["restaurant_id"]; isOneToOne: false; referencedRelation: "restaurants"; referencedColumns: ["id"] },
        ];
      };
      orders: {
        Row: {
          accepted_at: string | null;
          admin_assigned_at: string | null;
          admin_assigned_by: string | null;
          address: string | null;
          delivery_address_label: string | null;
          alerted_at: string | null;
          archived_at: string | null;
          client_code: string;
          client_request_key: string | null;
          client_name: string;
          code_confirmation_livraison: string | null;
          commission_vivis: number;
          created_at: string;
          delivered_at: string | null;
          delai_preparation_minutes: number | null;
          delivery_difficult_access: boolean;
          delivery_contact: string | null;
          delivery_distance_km: number | null;
          delivery_distributor_amount: number | null;
          delivery_driver_amount: number | null;
          delivery_driver_share_percent: number | null;
          delivery_landmark: string | null;
          delivery_night: boolean;
          delivery_quartier: string | null;
          delivery_zone: string | null;
          delivery_vivis_amount: number | null;
          driver_dispatch_enabled: boolean;
          driver_lat: number | null;
          description: string | null;
          driver_code: string | null;
          driver_location_updated_at: string | null;
          driver_lng: number | null;
          driver_name: string | null;
          estimation_preparation_minutes: number | null;
          external_order_ref: string | null;
          fee: number;
          gps_tracking_enabled: boolean;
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
          picked_up_at: string | null;
          pickup_alert_level: string;
          pickup_reported_at: string | null;
          reassignment_count: number;
          ready_at: string | null;
          parcel_direction: string | null;
          paiement_mode: string;
          paiement_statut: string;
          payment_method: string | null;
          part_restaurant: number;
          payment_reference: string | null;
          pickup_address: string | null;
          pickup_contact: string | null;
          pickup_scheduled_at: string | null;
          rated_at: string | null;
          rating: number | null;
          ref: string;
          restaurant_id: string | null;
          restaurant_delivered_at: string | null;
          review: string | null;
          status: string;
          source_type: string;
          statut_preparation: string | null;
          type_commande: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          admin_assigned_at?: string | null;
          admin_assigned_by?: string | null;
          address?: string | null;
          delivery_address_label?: string | null;
          alerted_at?: string | null;
          archived_at?: string | null;
          client_code: string;
          client_request_key?: string | null;
          client_name: string;
          code_confirmation_livraison?: string | null;
          commission_vivis?: number;
          created_at?: string;
          delivered_at?: string | null;
          delai_preparation_minutes?: number | null;
          delivery_difficult_access?: boolean;
          delivery_contact?: string | null;
          delivery_distance_km?: number | null;
          delivery_distributor_amount?: number | null;
          delivery_driver_amount?: number | null;
          delivery_driver_share_percent?: number | null;
          delivery_landmark?: string | null;
          delivery_night?: boolean;
          delivery_quartier?: string | null;
          delivery_zone?: string | null;
          delivery_vivis_amount?: number | null;
          driver_dispatch_enabled?: boolean;
          driver_lat?: number | null;
          description?: string | null;
          driver_code?: string | null;
          driver_location_updated_at?: string | null;
          driver_lng?: number | null;
          driver_name?: string | null;
          estimation_preparation_minutes?: number | null;
          external_order_ref?: string | null;
          fee?: number;
          gps_tracking_enabled?: boolean;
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
          picked_up_at?: string | null;
          pickup_alert_level?: string;
          pickup_reported_at?: string | null;
          reassignment_count?: number;
          ready_at?: string | null;
          parcel_direction?: string | null;
          paiement_mode?: string;
          paiement_statut?: string;
          payment_method?: string | null;
          part_restaurant?: number;
          payment_reference?: string | null;
          pickup_address?: string | null;
          pickup_contact?: string | null;
          pickup_scheduled_at?: string | null;
          rated_at?: string | null;
          rating?: number | null;
          ref: string;
          restaurant_id?: string | null;
          restaurant_delivered_at?: string | null;
          review?: string | null;
          status?: string;
          source_type?: string;
          statut_preparation?: string | null;
          type_commande?: string;
        };
        Update: {
          accepted_at?: string | null;
          admin_assigned_at?: string | null;
          admin_assigned_by?: string | null;
          address?: string | null;
          delivery_address_label?: string | null;
          alerted_at?: string | null;
          archived_at?: string | null;
          client_code?: string;
          client_request_key?: string | null;
          client_name?: string;
          code_confirmation_livraison?: string | null;
          commission_vivis?: number;
          created_at?: string;
          delivered_at?: string | null;
          delai_preparation_minutes?: number | null;
          delivery_difficult_access?: boolean;
          delivery_contact?: string | null;
          delivery_distance_km?: number | null;
          delivery_distributor_amount?: number | null;
          delivery_driver_amount?: number | null;
          delivery_driver_share_percent?: number | null;
          delivery_landmark?: string | null;
          delivery_night?: boolean;
          delivery_quartier?: string | null;
          delivery_zone?: string | null;
          delivery_vivis_amount?: number | null;
          driver_dispatch_enabled?: boolean;
          driver_lat?: number | null;
          description?: string | null;
          driver_code?: string | null;
          driver_location_updated_at?: string | null;
          driver_lng?: number | null;
          driver_name?: string | null;
          estimation_preparation_minutes?: number | null;
          external_order_ref?: string | null;
          fee?: number;
          gps_tracking_enabled?: boolean;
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
          picked_up_at?: string | null;
          pickup_alert_level?: string;
          pickup_reported_at?: string | null;
          reassignment_count?: number;
          ready_at?: string | null;
          parcel_direction?: string | null;
          paiement_mode?: string;
          paiement_statut?: string;
          payment_method?: string | null;
          part_restaurant?: number;
          payment_reference?: string | null;
          pickup_address?: string | null;
          pickup_contact?: string | null;
          pickup_scheduled_at?: string | null;
          rated_at?: string | null;
          rating?: number | null;
          ref?: string;
          restaurant_id?: string | null;
          restaurant_delivered_at?: string | null;
          review?: string | null;
          status?: string;
          source_type?: string;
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
      restaurant_order_invoices: {
        Row: {
          created_at: string;
          currency: string;
          delivery_fee: number;
          delivery_neighborhood: string | null;
          goods_amount: number;
          id: string;
          invoice_number: string;
          invoice_type: string;
          issued_at: string;
          issuer_address: string | null;
          issuer_code: string | null;
          issuer_name: string;
          issuer_phone: string | null;
          line_items: Json;
          order_id: string;
          order_ref: string;
          recipient_name: string;
          recipient_phone: string | null;
          restaurant_id: string;
          total_amount: number;
        };
        Insert: {
          created_at?: string;
          currency?: string;
          delivery_fee?: number;
          delivery_neighborhood?: string | null;
          goods_amount?: number;
          id?: string;
          invoice_number: string;
          invoice_type: string;
          issued_at?: string;
          issuer_address?: string | null;
          issuer_code?: string | null;
          issuer_name: string;
          issuer_phone?: string | null;
          line_items?: Json;
          order_id: string;
          order_ref: string;
          recipient_name: string;
          recipient_phone?: string | null;
          restaurant_id: string;
          total_amount?: number;
        };
        Update: {
          created_at?: string;
          currency?: string;
          delivery_fee?: number;
          delivery_neighborhood?: string | null;
          goods_amount?: number;
          id?: string;
          invoice_number?: string;
          invoice_type?: string;
          issued_at?: string;
          issuer_address?: string | null;
          issuer_code?: string | null;
          issuer_name?: string;
          issuer_phone?: string | null;
          line_items?: Json;
          order_id?: string;
          order_ref?: string;
          recipient_name?: string;
          recipient_phone?: string | null;
          restaurant_id?: string;
          total_amount?: number;
        };
        Relationships: [
          {
            foreignKeyName: "restaurant_order_invoices_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "restaurant_order_invoices_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      thermal_printer_settings: {
        Row: {
          auto_print: boolean;
          id: string;
          paper_width: string;
          restaurant_id: string | null;
          scope_type: string;
          updated_at: string;
          updated_by_role: string;
        };
        Insert: {
          auto_print?: boolean;
          id?: string;
          paper_width?: string;
          restaurant_id?: string | null;
          scope_type: string;
          updated_at?: string;
          updated_by_role?: string;
        };
        Update: {
          auto_print?: boolean;
          id?: string;
          paper_width?: string;
          restaurant_id?: string | null;
          scope_type?: string;
          updated_at?: string;
          updated_by_role?: string;
        };
        Relationships: [
          {
            foreignKeyName: "thermal_printer_settings_restaurant_id_fkey";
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
          prix_promo: number | null;
          promotion_debut: string | null;
          promotion_fin: string | null;
          mis_en_avant: boolean;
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
          prix_promo?: number | null;
          promotion_debut?: string | null;
          promotion_fin?: string | null;
          mis_en_avant?: boolean;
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
          prix_promo?: number | null;
          promotion_debut?: string | null;
          promotion_fin?: string | null;
          mis_en_avant?: boolean;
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
      wallet_accounts: {
        Row: {
          created_at: string;
          owner_code: string;
          owner_name: string;
          owner_role: string;
        };
        Insert: {
          created_at?: string;
          owner_code: string;
          owner_name: string;
          owner_role: string;
        };
        Update: {
          created_at?: string;
          owner_code?: string;
          owner_name?: string;
          owner_role?: string;
        };
        Relationships: [];
      };
      wallet_adjustments: {
        Row: {
          action: string;
          actor_code: string;
          amount: number;
          created_at: string;
          id: string;
          owner_code: string;
          reason: string;
          source_adjustment_id: string | null;
          source_order_id: string | null;
        };
        Insert: {
          action: string;
          actor_code: string;
          amount: number;
          created_at?: string;
          id?: string;
          owner_code: string;
          reason: string;
          source_adjustment_id?: string | null;
          source_order_id?: string | null;
        };
        Update: {
          action?: string;
          actor_code?: string;
          amount?: number;
          created_at?: string;
          id?: string;
          owner_code?: string;
          reason?: string;
          source_adjustment_id?: string | null;
          source_order_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "wallet_adjustments_source_adjustment_id_fkey";
            columns: ["source_adjustment_id"];
            isOneToOne: false;
            referencedRelation: "wallet_adjustments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wallet_adjustments_source_order_id_fkey";
            columns: ["source_order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      restaurants: {
        Row: {
          adresse: string | null;
          api_dispatch_mode: string;
          api_integration_enabled: boolean;
          api_key_hash: string | null;
          api_key_prefix: string | null;
          api_webhook_url: string | null;
          categorie_restaurant: string | null;
          created_at: string;
          description: string | null;
          horaires: NonNullable<Json>;
          id: string;
          invoice_code: string;
          latitude: number | null;
          logo_url: string | null;
          longitude: number | null;
          mobile_money_fournisseur: string | null;
          mobile_money_numero: string | null;
          mode_reversement: string;
          nom: string;
          postal_address: string | null;
          ouvert: boolean;
          partenaire: boolean;
          quartier: string | null;
          repere: string | null;
          business_category: string | null;
          business_specialty: string | null;
          business_name: string | null;
          manager_name: string | null;
          statut: string;
          taux_commission_bps: number;
          telephone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          adresse?: string | null;
          api_dispatch_mode?: string;
          api_integration_enabled?: boolean;
          api_key_hash?: string | null;
          api_key_prefix?: string | null;
          api_webhook_url?: string | null;
          categorie_restaurant?: string | null;
          created_at?: string;
          description?: string | null;
          horaires?: NonNullable<Json>;
          id?: string;
          invoice_code?: string;
          latitude?: number | null;
          logo_url?: string | null;
          longitude?: number | null;
          mobile_money_fournisseur?: string | null;
          mobile_money_numero?: string | null;
          mode_reversement?: string;
          nom: string;
          postal_address?: string | null;
          ouvert?: boolean;
          partenaire?: boolean;
          quartier?: string | null;
          repere?: string | null;
          business_category?: string | null;
          business_specialty?: string | null;
          business_name?: string | null;
          manager_name?: string | null;
          statut?: string;
          taux_commission_bps?: number;
          telephone?: string | null;
          updated_at?: string;
        };
        Update: {
          adresse?: string | null;
          api_dispatch_mode?: string;
          api_integration_enabled?: boolean;
          api_key_hash?: string | null;
          api_key_prefix?: string | null;
          api_webhook_url?: string | null;
          categorie_restaurant?: string | null;
          created_at?: string;
          description?: string | null;
          horaires?: NonNullable<Json>;
          id?: string;
          invoice_code?: string;
          latitude?: number | null;
          logo_url?: string | null;
          longitude?: number | null;
          mobile_money_fournisseur?: string | null;
          mobile_money_numero?: string | null;
          mode_reversement?: string;
          nom?: string;
          postal_address?: string | null;
          ouvert?: boolean;
          partenaire?: boolean;
          quartier?: string | null;
          repere?: string | null;
          business_category?: string | null;
          business_specialty?: string | null;
          business_name?: string | null;
          manager_name?: string | null;
          statut?: string;
          taux_commission_bps?: number;
          telephone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      support_settings: {
        Row: {
          id: number;
          updated_at: string;
          updated_by: string;
          whatsapp_enabled: boolean;
          whatsapp_greeting: string;
          whatsapp_number: string;
        };
        Insert: {
          id: number;
          updated_at?: string;
          updated_by?: string;
          whatsapp_enabled?: boolean;
          whatsapp_greeting?: string;
          whatsapp_number?: string;
        };
        Update: {
          id?: number;
          updated_at?: string;
          updated_by?: string;
          whatsapp_enabled?: boolean;
          whatsapp_greeting?: string;
          whatsapp_number?: string;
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
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          id: string;
        };
        Insert: {
          created_at?: string;
          display_name?: string | null;
          id: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          id?: string;
        };
        Relationships: [];
      };
      client_addresses: {
        Row: {
          created_at: string;
          icon_type: string;
          id: string;
          is_default: boolean;
          label: string;
          landmark: string;
          latitude: number | null;
          longitude: number | null;
          neighborhood: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          icon_type: string;
          id?: string;
          is_default?: boolean;
          label: string;
          landmark: string;
          latitude?: number | null;
          longitude?: number | null;
          neighborhood: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          icon_type?: string;
          id?: string;
          is_default?: boolean;
          label?: string;
          landmark?: string;
          latitude?: number | null;
          longitude?: number | null;
          neighborhood?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_addresses_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      claim_external_webhook_events: {
        Args: { _lease_seconds?: number; _limit?: number };
        Returns: Database["public"]["Tables"]["external_webhook_outbox"]["Row"][];
        SetofOptions: {
          from: "*";
          to: "external_webhook_outbox";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      consume_external_api_rate_limit: {
        Args: { _api_key_hash: string; _limit?: number };
        Returns: boolean;
      };
      create_external_restaurant_order: {
        Args: {
          _api_key_hash: string;
          _customer_name: string;
          _customer_phone: string;
          _delivery_address_details: string;
          _delivery_neighborhood: string;
          _external_order_ref: string;
          _items: Json;
          _items_total_fcfa: number;
          _payment_method: string;
          _payment_status: string;
          _restaurant_id: string;
        };
        Returns: Json;
      };
      create_customer_access_code: {
        Args: {
          _auth_user_id: string;
          _email: string;
          _initials: string;
          _name: string;
          _phone: string;
        };
        Returns: string;
      };
      create_access_code: {
        Args: {
          _initials: string;
          _name: string;
          _restaurant_id: string | null;
          _role: string;
        };
        Returns: string;
      };
      process_pickup_supervision: { Args: Record<PropertyKey, never>; Returns: Json };
      reassign_pickup_order: { Args: { _driver_code: string; _order_id: string }; Returns: { ref: string; driver_name: string }[] };
      lift_driver_pickup_suspension: { Args: { _driver_code: string }; Returns: boolean };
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
          target_driver_code: string | null;
          token: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "driver_push_queue";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      claim_account_push: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Tables"]["account_push_queue"]["Row"][];
        SetofOptions: {
          from: "*";
          to: "account_push_queue";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      enqueue_unaccepted_order_push: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      mark_notifications_read: {
        Args: {
          _order_event_id: number;
          _owner_code: string;
          _signup_event_id: number;
          _stock_event_id: number;
        };
        Returns: Database["public"]["Tables"]["notification_read_state"]["Row"];
      };
      creer_commande_restaurant: {
        Args: {
          _address: string;
          _code: string;
          _coordinates: Json;
          _delivery_contact: string;
          _delivery_fee: number;
          _lines: Json;
          _payment_mode: string;
          _restaurant_id: string;
        };
        Returns: Json;
      };
      creer_commande_restaurant_avec_paiement: {
        Args: {
          _address: string;
          _code: string;
          _coordinates: Json;
          _delivery_contact: string;
          _delivery_fee: number;
          _lines: Json;
          _payment_method: string;
          _payment_mode: string;
          _payment_reference: string | null;
          _restaurant_id: string;
        };
        Returns: Json;
      };
      creer_commande_restaurant_tarife_avec_paiement: {
        Args: {
          _address: string;
          _calculated_delivery_fee: number;
          _code: string;
          _coordinates: Json;
          _delivery_contact: string;
          _delivery_difficult_access: boolean;
          _delivery_distance_km: number;
          _delivery_fee: number;
          _delivery_night: boolean;
          _delivery_quartier: string;
          _delivery_zone: string;
          _lines: Json;
          _payment_method: string;
          _payment_mode: string;
          _payment_reference: string | null;
          _restaurant_id: string;
        };
        Returns: Json;
      };
      create_restaurant_order_idempotent: {
        Args: {
          _address: string;
          _calculated_delivery_fee: number | null;
          _code: string;
          _coordinates: Json;
          _delivery_contact: string;
          _delivery_difficult_access: boolean;
          _delivery_distance_km: number | null;
          _delivery_fee: number;
          _delivery_night: boolean;
          _delivery_quartier: string | null;
          _delivery_address_label: string;
          _delivery_landmark: string;
          _delivery_zone: string | null;
          _lines: Json;
          _payment_method: string;
          _payment_mode: string;
          _payment_reference: string | null;
          _request_key: string;
          _restaurant_id: string;
        };
        Returns: Json;
      };
      create_customer_parcel_order: {
        Args: {
          _code: string;
          _delivery_address: string;
          _delivery_contact: string;
          _description: string;
          _fee: number;
          _lat: number | null;
          _lng: number | null;
          _parcel_direction: string;
          _pickup_address: string;
          _pickup_contact: string;
          _pickup_scheduled_at: string | null;
          _request_key: string;
        };
        Returns: Json;
      };
      activate_scheduled_parcel_orders: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      assign_order_to_driver: {
        Args: { _driver_code: string; _order_id: string };
        Returns: { driver_name: string; ref: string }[];
      };
      accept_order_as_driver: {
        Args: { _driver_code: string; _order_id: string };
        Returns: boolean;
      };
      set_driver_availability: {
        Args: { _available: boolean; _driver_code: string };
        Returns: boolean;
      };
      save_order_history_action: {
        Args: { _action: string; _actor_code: string; _order_id: string; _target_code: string };
        Returns: boolean;
      };
      admin_wallet_adjustment: {
        Args: {
          _action: string;
          _amount?: number | null;
          _owner_code: string;
          _reason?: string | null;
          _source_adjustment_id?: string | null;
          _source_order_id?: string | null;
        };
        Returns: number;
      };
      admin_wallet_reset_since_metrics: {
        Args: { _owner_code: string; _reason: string };
        Returns: number;
      };
      admin_record_driver_payout: {
        Args: {
          _amount: number;
          _driver_code: string;
          _frequency: string;
          _note?: string | null;
          _payment_method: string;
          _period_end: string;
          _period_label: string | null;
          _period_start: string;
          _reference?: string | null;
        };
        Returns: string;
      };
      archive_daily_orders: { Args: Record<PropertyKey, never>; Returns: number };
      expirer_commandes_restaurant: { Args: Record<PropertyKey, never>; Returns: number };
      restaurant_action: {
        Args: { _action: string; _code: string; _minutes?: number; _order_id: string };
        Returns: boolean;
      };
      get_restaurant_dish_stats: {
        Args: { _client_code: string | null; _restaurant_id: string | null };
        Returns: {
          average_rating: number | null;
          category_rank: number;
          dish_id: string;
          like_count: number;
          liked_by_me: boolean;
          order_count: number;
          rating_count: number;
        }[];
      };
      toggle_restaurant_dish_like: {
        Args: { _client_code: string; _dish_id: string };
        Returns: { like_count: number; liked: boolean }[];
      };
      transition_livraison_restaurant: {
        Args: { _action: string; _code: string; _code_confirmation?: string; _order_id: string };
        Returns: boolean;
      };
      transition_livraison_colis: {
        Args: { _action: string; _code: string; _order_id: string };
        Returns: boolean;
      };
      record_driver_order_location: {
        Args: { _driver_code: string; _lat: number; _lng: number; _order_id: string };
        Returns: boolean;
      };
      publish_imported_menu: {
        Args: { _categories: Json; _code: string; _draft_id: string };
        Returns: Json;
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
