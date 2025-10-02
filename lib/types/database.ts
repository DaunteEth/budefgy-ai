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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          available: number | null
          balance: number
          class: Database["public"]["Enums"]["account_class"]
          created_at: string
          currency: string
          external_id: string | null
          id: string
          institution: string | null
          is_closed: boolean
          metadata: Json
          name: string
          source: Database["public"]["Enums"]["account_source"]
          updated_at: string
          user_id: string
        }
        Insert: {
          available?: number | null
          balance?: number
          class?: Database["public"]["Enums"]["account_class"]
          created_at?: string
          currency?: string
          external_id?: string | null
          id?: string
          institution?: string | null
          is_closed?: boolean
          metadata?: Json
          name: string
          source?: Database["public"]["Enums"]["account_source"]
          updated_at?: string
          user_id: string
        }
        Update: {
          available?: number | null
          balance?: number
          class?: Database["public"]["Enums"]["account_class"]
          created_at?: string
          currency?: string
          external_id?: string | null
          id?: string
          institution?: string | null
          is_closed?: boolean
          metadata?: Json
          name?: string
          source?: Database["public"]["Enums"]["account_source"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assets: {
        Row: {
          created_at: string
          id: string
          metadata: Json
          name: string
          type: string
          updated_at: string
          user_id: string
          value: number | null
        }
        Insert: {
          created_at?: string
          id?: string
          metadata?: Json
          name: string
          type: string
          updated_at?: string
          user_id: string
          value?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          metadata?: Json
          name?: string
          type?: string
          updated_at?: string
          user_id?: string
          value?: number | null
        }
        Relationships: []
      }
      debts: {
        Row: {
          account_id: string | null
          apr: number
          balance: number
          created_at: string
          id: string
          maturity_date: string | null
          metadata: Json
          min_payment_amount: number | null
          min_payment_method: string
          name: string
          opened_date: string | null
          payment_frequency: string | null
          term_months: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          apr?: number
          balance?: number
          created_at?: string
          id?: string
          maturity_date?: string | null
          metadata?: Json
          min_payment_amount?: number | null
          min_payment_method?: string
          name: string
          opened_date?: string | null
          payment_frequency?: string | null
          term_months?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          apr?: number
          balance?: number
          created_at?: string
          id?: string
          maturity_date?: string | null
          metadata?: Json
          min_payment_amount?: number | null
          min_payment_method?: string
          name?: string
          opened_date?: string | null
          payment_frequency?: string | null
          term_months?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "debts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts_view"
            referencedColumns: ["id"]
          },
        ]
      }
      recommendation_runs: {
        Row: {
          finished_at: string | null
          id: string
          meta: Json
          started_at: string
          status: string
          user_id: string | null
        }
        Insert: {
          finished_at?: string | null
          id?: string
          meta?: Json
          started_at?: string
          status?: string
          user_id?: string | null
        }
        Update: {
          finished_at?: string | null
          id?: string
          meta?: Json
          started_at?: string
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      recommendations: {
        Row: {
          action: string | null
          body: string | null
          created_at: string
          engagement: Json
          expires_at: string | null
          id: string
          priority: number
          signal_id: string | null
          status: Database["public"]["Enums"]["recommendation_status"]
          target_id: string | null
          target_type: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          action?: string | null
          body?: string | null
          created_at?: string
          engagement?: Json
          expires_at?: string | null
          id?: string
          priority?: number
          signal_id?: string | null
          status?: Database["public"]["Enums"]["recommendation_status"]
          target_id?: string | null
          target_type?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          action?: string | null
          body?: string | null
          created_at?: string
          engagement?: Json
          expires_at?: string | null
          id?: string
          priority?: number
          signal_id?: string | null
          status?: Database["public"]["Enums"]["recommendation_status"]
          target_id?: string | null
          target_type?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recommendations_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recommendations_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals_with_decay"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_transactions: {
        Row: {
          account_id: string | null
          active: boolean
          amount_estimate: number | null
          cadence: string
          created_at: string
          direction: Database["public"]["Enums"]["txn_type"]
          id: string
          interval_days: number | null
          last_seen_at: string | null
          matcher: Json
          name: string
          next_due_date: string | null
          next_due_date_estimated: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          active?: boolean
          amount_estimate?: number | null
          cadence?: string
          created_at?: string
          direction?: Database["public"]["Enums"]["txn_type"]
          id?: string
          interval_days?: number | null
          last_seen_at?: string | null
          matcher?: Json
          name: string
          next_due_date?: string | null
          next_due_date_estimated?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          active?: boolean
          amount_estimate?: number | null
          cadence?: string
          created_at?: string
          direction?: Database["public"]["Enums"]["txn_type"]
          id?: string
          interval_days?: number | null
          last_seen_at?: string | null
          matcher?: Json
          name?: string
          next_due_date?: string | null
          next_due_date_estimated?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts_view"
            referencedColumns: ["id"]
          },
        ]
      }
      signals: {
        Row: {
          context: Json
          created_at: string
          cycle_window: unknown | null
          entity_id: string | null
          entity_type: string | null
          expires_at: string | null
          id: string
          kind: string
          score: number
          severity: Database["public"]["Enums"]["signal_severity"]
          status: string
          time_relevance: Json
          user_id: string
        }
        Insert: {
          context?: Json
          created_at?: string
          cycle_window?: unknown | null
          entity_id?: string | null
          entity_type?: string | null
          expires_at?: string | null
          id?: string
          kind: string
          score?: number
          severity?: Database["public"]["Enums"]["signal_severity"]
          status?: string
          time_relevance?: Json
          user_id: string
        }
        Update: {
          context?: Json
          created_at?: string
          cycle_window?: unknown | null
          entity_id?: string | null
          entity_type?: string | null
          expires_at?: string | null
          id?: string
          kind?: string
          score?: number
          severity?: Database["public"]["Enums"]["signal_severity"]
          status?: string
          time_relevance?: Json
          user_id?: string
        }
        Relationships: []
      }
      strategy_config: {
        Row: {
          created_at: string
          id: string
          risk_guardrails: Json
          routing_prefs: Json
          updated_at: string
          user_id: string
          vehicle_prefs: Json
        }
        Insert: {
          created_at?: string
          id?: string
          risk_guardrails?: Json
          routing_prefs?: Json
          updated_at?: string
          user_id: string
          vehicle_prefs?: Json
        }
        Update: {
          created_at?: string
          id?: string
          risk_guardrails?: Json
          routing_prefs?: Json
          updated_at?: string
          user_id?: string
          vehicle_prefs?: Json
        }
        Relationships: []
      }
      transactions: {
        Row: {
          account_id: string
          amount: number
          category: string | null
          created_at: string
          description: string | null
          external_id: string | null
          id: string
          merchant: string | null
          occurred_at: string | null
          original: Json | null
          pending: boolean
          posted_at: string
          source: Database["public"]["Enums"]["account_source"]
          txn_type: Database["public"]["Enums"]["txn_type"]
          user_id: string
        }
        Insert: {
          account_id: string
          amount: number
          category?: string | null
          created_at?: string
          description?: string | null
          external_id?: string | null
          id?: string
          merchant?: string | null
          occurred_at?: string | null
          original?: Json | null
          pending?: boolean
          posted_at: string
          source?: Database["public"]["Enums"]["account_source"]
          txn_type?: Database["public"]["Enums"]["txn_type"]
          user_id: string
        }
        Update: {
          account_id?: string
          amount?: number
          category?: string | null
          created_at?: string
          description?: string | null
          external_id?: string | null
          id?: string
          merchant?: string | null
          occurred_at?: string | null
          original?: Json | null
          pending?: boolean
          posted_at?: string
          source?: Database["public"]["Enums"]["account_source"]
          txn_type?: Database["public"]["Enums"]["txn_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts_view"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      accounts_view: {
        Row: {
          available: number | null
          balance: number | null
          class: Database["public"]["Enums"]["account_class"] | null
          created_at: string | null
          currency: string | null
          external_id: string | null
          id: string | null
          institution: string | null
          is_closed: boolean | null
          metadata: Json | null
          name: string | null
          source: Database["public"]["Enums"]["account_source"] | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          available?: number | null
          balance?: number | null
          class?: Database["public"]["Enums"]["account_class"] | null
          created_at?: string | null
          currency?: string | null
          external_id?: string | null
          id?: string | null
          institution?: string | null
          is_closed?: boolean | null
          metadata?: Json | null
          name?: string | null
          source?: Database["public"]["Enums"]["account_source"] | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          available?: number | null
          balance?: number | null
          class?: Database["public"]["Enums"]["account_class"] | null
          created_at?: string | null
          currency?: string | null
          external_id?: string | null
          id?: string | null
          institution?: string | null
          is_closed?: boolean | null
          metadata?: Json | null
          name?: string | null
          source?: Database["public"]["Enums"]["account_source"] | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      monthly_spend_by_category: {
        Row: {
          category: string | null
          inflow: number | null
          month: string | null
          outflow: number | null
          user_id: string | null
        }
        Relationships: []
      }
      monthly_spend_total: {
        Row: {
          inflow: number | null
          month: string | null
          outflow: number | null
          user_id: string | null
        }
        Relationships: []
      }
      signals_with_decay: {
        Row: {
          context: Json | null
          created_at: string | null
          cycle_window: unknown | null
          decay: number | null
          decayed_score: number | null
          entity_id: string | null
          entity_type: string | null
          expires_at: string | null
          half_life_days: number | null
          id: string | null
          kind: string | null
          score: number | null
          severity: Database["public"]["Enums"]["signal_severity"] | null
          status: string | null
          time_relevance: Json | null
          user_id: string | null
        }
        Insert: {
          context?: Json | null
          created_at?: string | null
          cycle_window?: unknown | null
          decay?: never
          decayed_score?: never
          entity_id?: string | null
          entity_type?: string | null
          expires_at?: string | null
          half_life_days?: never
          id?: string | null
          kind?: string | null
          score?: number | null
          severity?: Database["public"]["Enums"]["signal_severity"] | null
          status?: string | null
          time_relevance?: Json | null
          user_id?: string | null
        }
        Update: {
          context?: Json | null
          created_at?: string | null
          cycle_window?: unknown | null
          decay?: never
          decayed_score?: never
          entity_id?: string | null
          entity_type?: string | null
          expires_at?: string | null
          half_life_days?: never
          id?: string | null
          kind?: string | null
          score?: number | null
          severity?: Database["public"]["Enums"]["signal_severity"] | null
          status?: string | null
          time_relevance?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      transactions_view: {
        Row: {
          account_id: string | null
          amount: number | null
          category: string | null
          created_at: string | null
          description: string | null
          external_id: string | null
          id: string | null
          merchant: string | null
          occurred_at: string | null
          original: Json | null
          pending: boolean | null
          posted_at: string | null
          source: Database["public"]["Enums"]["account_source"] | null
          txn_type: Database["public"]["Enums"]["txn_type"] | null
          user_id: string | null
        }
        Insert: {
          account_id?: string | null
          amount?: number | null
          category?: string | null
          created_at?: string | null
          description?: string | null
          external_id?: string | null
          id?: string | null
          merchant?: string | null
          occurred_at?: never
          original?: Json | null
          pending?: boolean | null
          posted_at?: string | null
          source?: Database["public"]["Enums"]["account_source"] | null
          txn_type?: Database["public"]["Enums"]["txn_type"] | null
          user_id?: string | null
        }
        Update: {
          account_id?: string | null
          amount?: number | null
          category?: string | null
          created_at?: string | null
          description?: string | null
          external_id?: string | null
          id?: string | null
          merchant?: string | null
          occurred_at?: never
          original?: Json | null
          pending?: boolean | null
          posted_at?: string | null
          source?: Database["public"]["Enums"]["account_source"] | null
          txn_type?: Database["public"]["Enums"]["txn_type"] | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts_view"
            referencedColumns: ["id"]
          },
        ]
      }
      upcoming_recurring: {
        Row: {
          account_id: string | null
          amount_estimate: number | null
          cadence: string | null
          direction: Database["public"]["Enums"]["txn_type"] | null
          interval_days: number | null
          last_seen_at: string | null
          matcher: Json | null
          name: string | null
          next_due_date: string | null
          next_due_date_estimated: string | null
          recurring_id: string | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recurring_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts_view"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _drop_policy_if_exists: {
        Args: { pol_name: string; tbl: unknown }
        Returns: undefined
      }
      time_decay_weight: {
        Args:
          | { half_life_days: number; ts: string }
          | { half_life_days: number; ts: string }
          | { half_life_days: number; ts: string }
        Returns: number
      }
    }
    Enums: {
      account_class:
        | "depository"
        | "investment"
        | "credit"
        | "loan"
        | "debt"
        | "cash"
        | "other"
      account_source: "plaid" | "manual" | "system"
      recommendation_status:
        | "pending"
        | "shown"
        | "accepted"
        | "dismissed"
        | "expired"
      signal_severity: "info" | "low" | "medium" | "high" | "critical"
      txn_type:
        | "credit"
        | "debit"
        | "transfer"
        | "fee"
        | "interest"
        | "dividend"
        | "payment"
        | "refund"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      account_class: [
        "depository",
        "investment",
        "credit",
        "loan",
        "debt",
        "cash",
        "other",
      ],
      account_source: ["plaid", "manual", "system"],
      recommendation_status: [
        "pending",
        "shown",
        "accepted",
        "dismissed",
        "expired",
      ],
      signal_severity: ["info", "low", "medium", "high", "critical"],
      txn_type: [
        "credit",
        "debit",
        "transfer",
        "fee",
        "interest",
        "dividend",
        "payment",
        "refund",
      ],
    },
  },
} as const
