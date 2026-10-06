export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          city: string
          created_at: string
          id: string
          is_default: boolean
          label: string
          phone: string
          recipient_name: string
          state: string
          street: string
          updated_at: string
          user_id: string
        }
        Insert: {
          city: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          phone: string
          recipient_name: string
          state: string
          street: string
          updated_at?: string
          user_id: string
        }
        Update: {
          city?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          phone?: string
          recipient_name?: string
          state?: string
          street?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_label: string | null
          created_at: string
          details: Json
          entity_id: string | null
          entity_type: string
          id: string
          summary: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_label?: string | null
          created_at?: string
          details?: Json
          entity_id?: string | null
          entity_type: string
          id?: string
          summary?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_label?: string | null
          created_at?: string
          details?: Json
          entity_id?: string | null
          entity_type?: string
          id?: string
          summary?: string | null
        }
        Relationships: []
      }
      bank_accounts: {
        Row: {
          account_name: string
          account_number: string
          bank_code: string
          bank_name: string
          created_at: string
          id: string
          is_default: boolean
          paystack_recipient_code: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_name: string
          account_number: string
          bank_code: string
          bank_name: string
          created_at?: string
          id?: string
          is_default?: boolean
          paystack_recipient_code?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_name?: string
          account_number?: string
          bank_code?: string
          bank_name?: string
          created_at?: string
          id?: string
          is_default?: boolean
          paystack_recipient_code?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      banners: {
        Row: {
          created_at: string
          id: string
          image_url: string
          is_active: boolean
          link_url: string | null
          slot: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          is_active?: boolean
          link_url?: string | null
          slot: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          is_active?: boolean
          link_url?: string | null
          slot?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      bill_coupon_redemptions: {
        Row: {
          coupon_id: string
          created_at: string
          discount_kobo: number
          id: string
          order_id: string | null
          status: string
          user_id: string
          voided_at: string | null
          vtu_transaction_id: string | null
          wallet_tx_id: string | null
        }
        Insert: {
          coupon_id: string
          created_at?: string
          discount_kobo: number
          id?: string
          order_id?: string | null
          status?: string
          user_id: string
          voided_at?: string | null
          vtu_transaction_id?: string | null
          wallet_tx_id?: string | null
        }
        Update: {
          coupon_id?: string
          created_at?: string
          discount_kobo?: number
          id?: string
          order_id?: string | null
          status?: string
          user_id?: string
          voided_at?: string | null
          vtu_transaction_id?: string | null
          wallet_tx_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "bill_coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_coupon_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_coupon_redemptions_vtu_transaction_id_fkey"
            columns: ["vtu_transaction_id"]
            isOneToOne: true
            referencedRelation: "vtu_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_coupons: {
        Row: {
          announce: boolean
          banner_image_url: string | null
          banner_message: string | null
          banner_title: string | null
          code: string
          created_at: string
          description: string | null
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          is_active: boolean
          max_discount_kobo: number | null
          min_spend_kobo: number
          network_scope: string | null
          notify_users: boolean
          per_user_limit: number
          service_scope: string | null
          starts_at: string
          updated_at: string
          usage_limit: number | null
        }
        Insert: {
          announce?: boolean
          banner_image_url?: string | null
          banner_message?: string | null
          banner_title?: string | null
          code: string
          created_at?: string
          description?: string | null
          discount_type: string
          discount_value: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_kobo?: number | null
          min_spend_kobo?: number
          network_scope?: string | null
          notify_users?: boolean
          per_user_limit?: number
          service_scope?: string | null
          starts_at?: string
          updated_at?: string
          usage_limit?: number | null
        }
        Update: {
          announce?: boolean
          banner_image_url?: string | null
          banner_message?: string | null
          banner_title?: string | null
          code?: string
          created_at?: string
          description?: string | null
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_kobo?: number | null
          min_spend_kobo?: number
          network_scope?: string | null
          notify_users?: boolean
          per_user_limit?: number
          service_scope?: string | null
          starts_at?: string
          updated_at?: string
          usage_limit?: number | null
        }
        Relationships: []
      }
      bill_pricing: {
        Row: {
          cost_price_kobo: number | null
          created_at: string
          discount_percent: number
          draft_sell_price_kobo: number | null
          id: string
          is_active: boolean
          label: string
          markup_type: string
          markup_value: number
          max_amount_kobo: number | null
          metadata: Json
          min_amount_kobo: number | null
          network: string
          plan_code: string | null
          preset_amount_kobo: number | null
          provider: string
          published_at: string | null
          sell_price_kobo: number | null
          service: string
          size_label: string | null
          sort_order: number
          updated_at: string
          validity_label: string | null
        }
        Insert: {
          cost_price_kobo?: number | null
          created_at?: string
          discount_percent?: number
          draft_sell_price_kobo?: number | null
          id?: string
          is_active?: boolean
          label: string
          markup_type?: string
          markup_value?: number
          max_amount_kobo?: number | null
          metadata?: Json
          min_amount_kobo?: number | null
          network: string
          plan_code?: string | null
          preset_amount_kobo?: number | null
          provider?: string
          published_at?: string | null
          sell_price_kobo?: number | null
          service: string
          size_label?: string | null
          sort_order?: number
          updated_at?: string
          validity_label?: string | null
        }
        Update: {
          cost_price_kobo?: number | null
          created_at?: string
          discount_percent?: number
          draft_sell_price_kobo?: number | null
          id?: string
          is_active?: boolean
          label?: string
          markup_type?: string
          markup_value?: number
          max_amount_kobo?: number | null
          metadata?: Json
          min_amount_kobo?: number | null
          network?: string
          plan_code?: string | null
          preset_amount_kobo?: number | null
          provider?: string
          published_at?: string | null
          sell_price_kobo?: number | null
          service?: string
          size_label?: string | null
          sort_order?: number
          updated_at?: string
          validity_label?: string | null
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          created_at: string
          id: string
          product_id: string
          qty: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          qty?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          qty?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          color: string
          created_at: string
          emoji: string
          id: string
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          color?: string
          created_at?: string
          emoji?: string
          id?: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          color?: string
          created_at?: string
          emoji?: string
          id?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          coupon_id: string | null
          created_at: string
          id: string
          kind: string
          link: string | null
          title: string
          user_id: string | null
        }
        Insert: {
          body?: string | null
          coupon_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          title: string
          user_id?: string | null
        }
        Update: {
          body?: string | null
          coupon_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "bill_coupons"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          emoji: string
          id: string
          line_total_kobo: number
          name: string
          order_id: string
          platform_fee_kobo: number
          product_id: string | null
          qty: number
          unit_price_kobo: number
          vendor_id: string | null
          vendor_payout_kobo: number
        }
        Insert: {
          created_at?: string
          emoji?: string
          id?: string
          line_total_kobo: number
          name: string
          order_id: string
          platform_fee_kobo?: number
          product_id?: string | null
          qty: number
          unit_price_kobo: number
          vendor_id?: string | null
          vendor_payout_kobo?: number
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          line_total_kobo?: number
          name?: string
          order_id?: string
          platform_fee_kobo?: number
          product_id?: string | null
          qty?: number
          unit_price_kobo?: number
          vendor_id?: string | null
          vendor_payout_kobo?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          coupon_id: string | null
          created_at: string
          delivery_address: string
          delivery_city: string
          delivery_name: string
          delivery_phone: string
          delivery_state: string
          discount_kobo: number
          id: string
          notes: string | null
          order_code: string
          payment_method: string
          shipping_kobo: number
          status: string
          subtotal_kobo: number
          total_kobo: number
          updated_at: string
          user_id: string
          wallet_tx_id: string | null
        }
        Insert: {
          coupon_id?: string | null
          created_at?: string
          delivery_address: string
          delivery_city: string
          delivery_name: string
          delivery_phone: string
          delivery_state: string
          discount_kobo?: number
          id?: string
          notes?: string | null
          order_code?: string
          payment_method?: string
          shipping_kobo?: number
          status?: string
          subtotal_kobo: number
          total_kobo: number
          updated_at?: string
          user_id: string
          wallet_tx_id?: string | null
        }
        Update: {
          coupon_id?: string | null
          created_at?: string
          delivery_address?: string
          delivery_city?: string
          delivery_name?: string
          delivery_phone?: string
          delivery_state?: string
          discount_kobo?: number
          id?: string
          notes?: string | null
          order_code?: string
          payment_method?: string
          shipping_kobo?: number
          status?: string
          subtotal_kobo?: number
          total_kobo?: number
          updated_at?: string
          user_id?: string
          wallet_tx_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "bill_coupons"
            referencedColumns: ["id"]
          },
        ]
      }
      paystack_transactions: {
        Row: {
          amount_kobo: number
          channel: string | null
          created_at: string
          credited_via: string | null
          currency: string | null
          gateway_response: string | null
          id: string
          metadata: Json
          paystack_id: number | null
          reference: string
          status: string
          updated_at: string
          user_id: string
          verified_at: string | null
          wallet_tx_id: string | null
        }
        Insert: {
          amount_kobo: number
          channel?: string | null
          created_at?: string
          credited_via?: string | null
          currency?: string | null
          gateway_response?: string | null
          id?: string
          metadata?: Json
          paystack_id?: number | null
          reference: string
          status?: string
          updated_at?: string
          user_id: string
          verified_at?: string | null
          wallet_tx_id?: string | null
        }
        Update: {
          amount_kobo?: number
          channel?: string | null
          created_at?: string
          credited_via?: string | null
          currency?: string | null
          gateway_response?: string | null
          id?: string
          metadata?: Json
          paystack_id?: number | null
          reference?: string
          status?: string
          updated_at?: string
          user_id?: string
          verified_at?: string | null
          wallet_tx_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "paystack_transactions_wallet_tx_id_fkey"
            columns: ["wallet_tx_id"]
            isOneToOne: false
            referencedRelation: "wallet_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_payouts: {
        Row: {
          created_at: string
          fee_kobo: number
          gross_kobo: number
          hold_until: string
          id: string
          net_kobo: number
          order_id: string
          order_item_id: string | null
          released_at: string | null
          released_reason: string | null
          released_tx_id: string | null
          seller_id: string
          status: string
          updated_at: string
          vendor_id: string
        }
        Insert: {
          created_at?: string
          fee_kobo: number
          gross_kobo: number
          hold_until: string
          id?: string
          net_kobo: number
          order_id: string
          order_item_id?: string | null
          released_at?: string | null
          released_reason?: string | null
          released_tx_id?: string | null
          seller_id: string
          status?: string
          updated_at?: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          fee_kobo?: number
          gross_kobo?: number
          hold_until?: string
          id?: string
          net_kobo?: number
          order_id?: string
          order_item_id?: string | null
          released_at?: string | null
          released_reason?: string | null
          released_tx_id?: string | null
          seller_id?: string
          status?: string
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pending_payouts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_payouts_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_payouts_released_tx_id_fkey"
            columns: ["released_tx_id"]
            isOneToOne: false
            referencedRelation: "wallet_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_payouts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category_slug: string
          colors: string[]
          created_at: string
          description: string | null
          emoji: string
          id: string
          image_url: string | null
          images: string[]
          is_active: boolean
          name: string
          old_price_kobo: number | null
          price_kobo: number
          product_type: string | null
          rating: number
          sizes: string[]
          slug: string
          sold: number
          stock: number
          updated_at: string
          vendor_id: string
        }
        Insert: {
          category_slug: string
          colors?: string[]
          created_at?: string
          description?: string | null
          emoji?: string
          id?: string
          image_url?: string | null
          images?: string[]
          is_active?: boolean
          name: string
          old_price_kobo?: number | null
          price_kobo: number
          product_type?: string | null
          rating?: number
          sizes?: string[]
          slug: string
          sold?: number
          stock?: number
          updated_at?: string
          vendor_id: string
        }
        Update: {
          category_slug?: string
          colors?: string[]
          created_at?: string
          description?: string | null
          emoji?: string
          id?: string
          image_url?: string | null
          images?: string[]
          is_active?: boolean
          name?: string
          old_price_kobo?: number | null
          price_kobo?: number
          product_type?: string | null
          rating?: number
          sizes?: string[]
          slug?: string
          sold?: number
          stock?: number
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_slug_fkey"
            columns: ["category_slug"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "products_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          referral_bonus_paid_at: string | null
          referral_code: string
          referred_by: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
          referral_bonus_paid_at?: string | null
          referral_code?: string
          referred_by?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          referral_bonus_paid_at?: string | null
          referral_code?: string
          referred_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          created_at: string
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          created_at?: string
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          created_at?: string
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vendors: {
        Row: {
          created_at: string
          emoji: string
          id: string
          is_active: boolean
          is_official: boolean
          is_verified: boolean
          name: string
          owner_id: string | null
          rating: number
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          emoji?: string
          id?: string
          is_active?: boolean
          is_official?: boolean
          is_verified?: boolean
          name: string
          owner_id?: string | null
          rating?: number
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          is_active?: boolean
          is_official?: boolean
          is_verified?: boolean
          name?: string
          owner_id?: string | null
          rating?: number
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      vtu_transactions: {
        Row: {
          amount_kobo: number
          charged_amount_kobo: number | null
          coupon_id: string | null
          created_at: string
          discount_kobo: number
          error_message: string | null
          id: string
          network: string | null
          original_amount_kobo: number | null
          pricing_id: string | null
          provider: string
          provider_reference: string | null
          recipient: string
          reference: string
          refund_tx_id: string | null
          request_payload: Json
          response_payload: Json
          service: string
          status: string
          updated_at: string
          user_id: string
          wallet_tx_id: string | null
        }
        Insert: {
          amount_kobo: number
          charged_amount_kobo?: number | null
          coupon_id?: string | null
          created_at?: string
          discount_kobo?: number
          error_message?: string | null
          id?: string
          network?: string | null
          original_amount_kobo?: number | null
          pricing_id?: string | null
          provider?: string
          provider_reference?: string | null
          recipient: string
          reference: string
          refund_tx_id?: string | null
          request_payload?: Json
          response_payload?: Json
          service: string
          status?: string
          updated_at?: string
          user_id: string
          wallet_tx_id?: string | null
        }
        Update: {
          amount_kobo?: number
          charged_amount_kobo?: number | null
          coupon_id?: string | null
          created_at?: string
          discount_kobo?: number
          error_message?: string | null
          id?: string
          network?: string | null
          original_amount_kobo?: number | null
          pricing_id?: string | null
          provider?: string
          provider_reference?: string | null
          recipient?: string
          reference?: string
          refund_tx_id?: string | null
          request_payload?: Json
          response_payload?: Json
          service?: string
          status?: string
          updated_at?: string
          user_id?: string
          wallet_tx_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vtu_transactions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "bill_coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vtu_transactions_pricing_id_fkey"
            columns: ["pricing_id"]
            isOneToOne: false
            referencedRelation: "bill_pricing"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vtu_transactions_refund_tx_id_fkey"
            columns: ["refund_tx_id"]
            isOneToOne: false
            referencedRelation: "wallet_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vtu_transactions_wallet_tx_id_fkey"
            columns: ["wallet_tx_id"]
            isOneToOne: false
            referencedRelation: "wallet_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_transactions: {
        Row: {
          amount_kobo: number
          balance_after_kobo: number
          category: Database["public"]["Enums"]["tx_category"]
          created_at: string
          description: string | null
          id: string
          metadata: Json
          reference: string
          status: Database["public"]["Enums"]["tx_status"]
          title: string
          type: Database["public"]["Enums"]["tx_type"]
          user_id: string
          wallet_id: string
        }
        Insert: {
          amount_kobo: number
          balance_after_kobo: number
          category: Database["public"]["Enums"]["tx_category"]
          created_at?: string
          description?: string | null
          id?: string
          metadata?: Json
          reference?: string
          status?: Database["public"]["Enums"]["tx_status"]
          title: string
          type: Database["public"]["Enums"]["tx_type"]
          user_id: string
          wallet_id: string
        }
        Update: {
          amount_kobo?: number
          balance_after_kobo?: number
          category?: Database["public"]["Enums"]["tx_category"]
          created_at?: string
          description?: string | null
          id?: string
          metadata?: Json
          reference?: string
          status?: Database["public"]["Enums"]["tx_status"]
          title?: string
          type?: Database["public"]["Enums"]["tx_type"]
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance_kobo: number
          created_at: string
          id: string
          updated_at: string
          user_id: string
          wallet_code: string
        }
        Insert: {
          balance_kobo?: number
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
          wallet_code?: string
        }
        Update: {
          balance_kobo?: number
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
          wallet_code?: string
        }
        Relationships: []
      }
      withdrawals: {
        Row: {
          amount_kobo: number
          bank_account_id: string
          created_at: string
          failure_reason: string | null
          id: string
          paystack_reference: string | null
          paystack_transfer_code: string | null
          status: string
          updated_at: string
          user_id: string
          wallet_tx_id: string | null
        }
        Insert: {
          amount_kobo: number
          bank_account_id: string
          created_at?: string
          failure_reason?: string | null
          id?: string
          paystack_reference?: string | null
          paystack_transfer_code?: string | null
          status?: string
          updated_at?: string
          user_id: string
          wallet_tx_id?: string | null
        }
        Update: {
          amount_kobo?: number
          bank_account_id?: string
          created_at?: string
          failure_reason?: string | null
          id?: string
          paystack_reference?: string | null
          paystack_transfer_code?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          wallet_tx_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "withdrawals_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "withdrawals_wallet_tx_id_fkey"
            columns: ["wallet_tx_id"]
            isOneToOne: false
            referencedRelation: "wallet_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_daily_series: { Args: { _days?: number }; Returns: Json }
      admin_dashboard_kpis: { Args: never; Returns: Json }
      apply_bill_markup: {
        Args: {
          _ids?: string[]
          _markup_type: string
          _markup_value: number
          _network: string
          _service: string
        }
        Returns: number
      }
      get_seller_pending_totals: {
        Args: { _seller_id: string }
        Returns: {
          pending_count: number
          pending_kobo: number
          releasable_kobo: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      pay_other_bill: {
        Args: {
          _amount_kobo: number
          _category: string
          _coupon_code?: string
          _provider: string
          _recipient: string
          _user_id: string
        }
        Returns: Json
      }
      paystack_credit_wallet: {
        Args: {
          _channel: string
          _currency: string
          _gateway_response: string
          _paid_amount_kobo: number
          _paystack_id: number
          _reference: string
          _source: string
        }
        Returns: Json
      }
      place_order_from_cart: {
        Args: {
          _coupon_code?: string
          _delivery_address: string
          _delivery_city: string
          _delivery_name: string
          _delivery_phone: string
          _delivery_state: string
          _notes?: string
          _payment_method?: string
          _user_id: string
        }
        Returns: {
          coupon_id: string | null
          created_at: string
          delivery_address: string
          delivery_city: string
          delivery_name: string
          delivery_phone: string
          delivery_state: string
          discount_kobo: number
          id: string
          notes: string | null
          order_code: string
          payment_method: string
          shipping_kobo: number
          status: string
          subtotal_kobo: number
          total_kobo: number
          updated_at: string
          user_id: string
          wallet_tx_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      preview_bill_coupon: {
        Args: {
          _amount_kobo: number
          _code: string
          _network: string
          _service: string
          _user_id: string
        }
        Returns: Json
      }
      publish_bill_pricing: {
        Args: { _network: string; _service: string }
        Returns: number
      }
      refund_bill_purchase: {
        Args: { _reason: string; _transaction_id: string }
        Returns: Json
      }
      release_due_pending_payouts: { Args: never; Returns: number }
      release_pending_payout: {
        Args: { _payout_id: string; _reason?: string }
        Returns: {
          created_at: string
          fee_kobo: number
          gross_kobo: number
          hold_until: string
          id: string
          net_kobo: number
          order_id: string
          order_item_id: string | null
          released_at: string | null
          released_reason: string | null
          released_tx_id: string | null
          seller_id: string
          status: string
          updated_at: string
          vendor_id: string
        }
        SetofOptions: {
          from: "*"
          to: "pending_payouts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_bill_purchase: {
        Args: {
          _coupon_code: string
          _network: string
          _pricing_id: string
          _provider: string
          _recipient: string
          _reference: string
          _request_payload: Json
          _requested_amount_kobo: number
          _service: string
          _title: string
          _user_id: string
        }
        Returns: Json
      }
      wallet_transact: {
        Args: {
          _amount_kobo: number
          _category: Database["public"]["Enums"]["tx_category"]
          _description?: string
          _metadata?: Json
          _title: string
          _type: Database["public"]["Enums"]["tx_type"]
          _user_id: string
        }
        Returns: {
          amount_kobo: number
          balance_after_kobo: number
          category: Database["public"]["Enums"]["tx_category"]
          created_at: string
          description: string | null
          id: string
          metadata: Json
          reference: string
          status: Database["public"]["Enums"]["tx_status"]
          title: string
          type: Database["public"]["Enums"]["tx_type"]
          user_id: string
          wallet_id: string
        }
        SetofOptions: {
          from: "*"
          to: "wallet_transactions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      wallet_transfer: {
        Args: {
          _amount_kobo: number
          _note?: string
          _recipient_code: string
          _sender_id: string
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "seller" | "user"
      tx_category:
        | "funding"
        | "airtime"
        | "data"
        | "electricity"
        | "tv"
        | "internet"
        | "order"
        | "referral"
        | "transfer"
        | "withdrawal"
        | "refund"
        | "marketplace"
        | "betting"
        | "sale_payout"
      tx_status: "pending" | "success" | "failed" | "reversed"
      tx_type: "credit" | "debit"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "seller", "user"],
      tx_category: [
        "funding",
        "airtime",
        "data",
        "electricity",
        "tv",
        "internet",
        "order",
        "referral",
        "transfer",
        "withdrawal",
        "refund",
        "marketplace",
        "betting",
        "sale_payout",
      ],
      tx_status: ["pending", "success", "failed", "reversed"],
      tx_type: ["credit", "debit"],
    },
  },
} as const
