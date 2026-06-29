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
      activity_items: {
        Row: {
          created_at: string
          id: string
          kind: string
          message: string
          payload: Json | null
        }
        Insert: {
          created_at?: string
          id?: string
          kind: string
          message: string
          payload?: Json | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          message?: string
          payload?: Json | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          boosted_spins_enabled: boolean
          follow_reward: number
          id: number
          like_reward: number
          like_reward_enabled: boolean
          share_reward: number
          skip_cost: number
          song_request_cost: number
          song_requests_enabled: boolean
          starter_royalties: number
          updated_at: string
          wheel_cooldown_seconds: number
          wheel_default_cost: number
          wheel_max_spin: number
        }
        Insert: {
          boosted_spins_enabled?: boolean
          follow_reward?: number
          id?: number
          like_reward?: number
          like_reward_enabled?: boolean
          share_reward?: number
          skip_cost?: number
          song_request_cost?: number
          song_requests_enabled?: boolean
          starter_royalties?: number
          updated_at?: string
          wheel_cooldown_seconds?: number
          wheel_default_cost?: number
          wheel_max_spin?: number
        }
        Update: {
          boosted_spins_enabled?: boolean
          follow_reward?: number
          id?: number
          like_reward?: number
          like_reward_enabled?: boolean
          share_reward?: number
          skip_cost?: number
          song_request_cost?: number
          song_requests_enabled?: boolean
          starter_royalties?: number
          updated_at?: string
          wheel_cooldown_seconds?: number
          wheel_default_cost?: number
          wheel_max_spin?: number
        }
        Relationships: []
      }
      song_requests: {
        Row: {
          created_at: string
          error: string | null
          id: string
          nickname: string | null
          profile_picture: string | null
          query: string
          requested_at: string
          status: string
          track: Json | null
          username: string
        }
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          nickname?: string | null
          profile_picture?: string | null
          query: string
          requested_at?: string
          status?: string
          track?: Json | null
          username: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          nickname?: string | null
          profile_picture?: string | null
          query?: string
          requested_at?: string
          status?: string
          track?: Json | null
          username?: string
        }
        Relationships: []
      }
      spotify_tokens: {
        Row: {
          access_token: string | null
          expires_at: number | null
          id: number
          refresh_token: string | null
          scope: string | null
          token_type: string | null
          updated_at: string
        }
        Insert: {
          access_token?: string | null
          expires_at?: number | null
          id?: number
          refresh_token?: string | null
          scope?: string | null
          token_type?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          expires_at?: number | null
          id?: number
          refresh_token?: string | null
          scope?: string | null
          token_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      viewer_profiles: {
        Row: {
          biggest_win: number
          comments: number
          created_at: string
          follows: number
          gifts_received: number
          last_seen: string
          last_spin_time: number | null
          nickname: string | null
          profile_picture: string | null
          royalty_balance: number
          shares: number
          skips_used: number
          song_requests: number
          total_royalties_spent: number
          total_royalties_won: number
          total_spins: number
          updated_at: string
          user_id: string | null
          username: string
        }
        Insert: {
          biggest_win?: number
          comments?: number
          created_at?: string
          follows?: number
          gifts_received?: number
          last_seen?: string
          last_spin_time?: number | null
          nickname?: string | null
          profile_picture?: string | null
          royalty_balance?: number
          shares?: number
          skips_used?: number
          song_requests?: number
          total_royalties_spent?: number
          total_royalties_won?: number
          total_spins?: number
          updated_at?: string
          user_id?: string | null
          username: string
        }
        Update: {
          biggest_win?: number
          comments?: number
          created_at?: string
          follows?: number
          gifts_received?: number
          last_seen?: string
          last_spin_time?: number | null
          nickname?: string | null
          profile_picture?: string | null
          royalty_balance?: number
          shares?: number
          skips_used?: number
          song_requests?: number
          total_royalties_spent?: number
          total_royalties_won?: number
          total_spins?: number
          updated_at?: string
          user_id?: string | null
          username?: string
        }
        Relationships: []
      }
      wheel_spins: {
        Row: {
          amount: number
          base: number
          created_at: string
          id: string
          multiplier: number
          reward: number
          username: string
        }
        Insert: {
          amount: number
          base: number
          created_at?: string
          id?: string
          multiplier: number
          reward: number
          username: string
        }
        Update: {
          amount?: number
          base?: number
          created_at?: string
          id?: string
          multiplier?: number
          reward?: number
          username?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const