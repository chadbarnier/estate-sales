
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "admin_audit": {
                  Row: {
                    "action": string,"admin_id": string | null,"created_at": string,"data": NonNullable<Json>,"id": string,"target": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"admin_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"target"?: string | null
                  }
                  Update: {
                    "action"?: string,"admin_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"target"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_audit_admin_id_fkey"
      columns: ["admin_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"app_settings": {
                  Row: {
                    "key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"care_tasks": {
                  Row: {
                    "cost_cents": number | null,"created_at": string,"done_at": string | null,"done_by": string | null,"due_date": string | null,"id": string,"notes": string | null,"sale_id": string | null,"seller_id": string,"status": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_cents"?: number | null,"created_at"?: string,"done_at"?: string | null,"done_by"?: string | null,"due_date"?: string | null,"id"?: string,"notes"?: string | null,"sale_id"?: string | null,"seller_id": string,"status"?: string,"type": string
                  }
                  Update: {
                    "cost_cents"?: number | null,"created_at"?: string,"done_at"?: string | null,"done_by"?: string | null,"due_date"?: string | null,"id"?: string,"notes"?: string | null,"sale_id"?: string | null,"seller_id"?: string,"status"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "care_tasks_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "care_tasks_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "public_sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "care_tasks_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "care_tasks_seller_id_fkey"
      columns: ["seller_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "channel": string,"created_at": string,"id": string,"payload": NonNullable<Json>,"read_at": string | null,"sent_at": string | null,"status": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel": string,"created_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"sent_at"?: string | null,"status"?: string,"type": string,"user_id": string
                  }
                  Update: {
                    "channel"?: string,"created_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"sent_at"?: string | null,"status"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "booking_blocked_until": string | null,"created_at": string,"display_name": string | null,"home_point": unknown,"home_suburb": string | null,"id": string,"mobile": string | null,"mobile_verified": boolean,"role": string,"strikes": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_blocked_until"?: string | null,"created_at"?: string,"display_name"?: string | null,"home_point"?: unknown,"home_suburb"?: string | null,"id": string,"mobile"?: string | null,"mobile_verified"?: boolean,"role"?: string,"strikes"?: number,"updated_at"?: string
                  }
                  Update: {
                    "booking_blocked_until"?: string | null,"created_at"?: string,"display_name"?: string | null,"home_point"?: unknown,"home_suburb"?: string | null,"id"?: string,"mobile"?: string | null,"mobile_verified"?: boolean,"role"?: string,"strikes"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sale_days": {
                  Row: {
                    "booked_entry_until": string | null,"closes_at": string,"day_date": string,"discount_pct": number,"id": string,"max_party": number,"opens_at": string,"sale_id": string,"slot_capacity": number,"slot_minutes": number,"slots_enabled": boolean,"walk_ins": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "booked_entry_until"?: string | null,"closes_at": string,"day_date": string,"discount_pct"?: number,"id"?: string,"max_party"?: number,"opens_at": string,"sale_id": string,"slot_capacity"?: number,"slot_minutes"?: number,"slots_enabled"?: boolean,"walk_ins"?: boolean
                  }
                  Update: {
                    "booked_entry_until"?: string | null,"closes_at"?: string,"day_date"?: string,"discount_pct"?: number,"id"?: string,"max_party"?: number,"opens_at"?: string,"sale_id"?: string,"slot_capacity"?: number,"slot_minutes"?: number,"slots_enabled"?: boolean,"walk_ins"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_days_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "public_sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_days_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_photos": {
                  Row: {
                    "alt_text": string | null,"created_at": string,"height": number,"id": string,"sale_id": string,"sort": number,"storage_path": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "alt_text"?: string | null,"created_at"?: string,"height": number,"id"?: string,"sale_id": string,"sort"?: number,"storage_path": string,"width": number
                  }
                  Update: {
                    "alt_text"?: string | null,"created_at"?: string,"height"?: number,"id"?: string,"sale_id"?: string,"sort"?: number,"storage_path"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_photos_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "public_sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_photos_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_reviews": {
                  Row: {
                    "action": string,"admin_id": string | null,"checklist": NonNullable<Json>,"created_at": string,"id": string,"message": string | null,"sale_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"admin_id"?: string | null,"checklist"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"message"?: string | null,"sale_id": string
                  }
                  Update: {
                    "action"?: string,"admin_id"?: string | null,"checklist"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"message"?: string | null,"sale_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_reviews_admin_id_fkey"
      columns: ["admin_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_reviews_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "public_sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_reviews_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"sales": {
                  Row: {
                    "access_flags": (string)[],"access_notes": string | null,"address_reveal_hours": number,"categories": (string)[],"contact_preference": string,"cover_photo_id": string | null,"created_at": string,"description": string | null,"display_name": string | null,"first_hour_minutes": number,"fuzzed_center": unknown,"highlights": (string)[],"house_rules": string | null,"id": string,"large_item_pickup": string | null,"location": unknown,"owner_id": string,"parking_notes": string | null,"payment_methods": (string)[],"postcode": string | null,"pricing_style": string | null,"published_at": string | null,"review_message": string | null,"sale_type": string | null,"search_tsv": unknown,"slug": string | null,"state": string | null,"status": string,"street": string | null,"submitted_at": string | null,"suburb": string | null,"timezone": string,"title": string | null,"trailer_needed": boolean,"updated_at": string,"wet_weather": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "access_flags"?: (string)[],"access_notes"?: string | null,"address_reveal_hours"?: number,"categories"?: (string)[],"contact_preference"?: string,"cover_photo_id"?: string | null,"created_at"?: string,"description"?: string | null,"display_name"?: string | null,"first_hour_minutes"?: number,"fuzzed_center"?: unknown,"highlights"?: (string)[],"house_rules"?: string | null,"id"?: string,"large_item_pickup"?: string | null,"location"?: unknown,"owner_id": string,"parking_notes"?: string | null,"payment_methods"?: (string)[],"postcode"?: string | null,"pricing_style"?: string | null,"published_at"?: string | null,"review_message"?: string | null,"sale_type"?: string | null,"search_tsv"?: never,"slug"?: string | null,"state"?: string | null,"status"?: string,"street"?: string | null,"submitted_at"?: string | null,"suburb"?: string | null,"timezone"?: string,"title"?: string | null,"trailer_needed"?: boolean,"updated_at"?: string,"wet_weather"?: string | null
                  }
                  Update: {
                    "access_flags"?: (string)[],"access_notes"?: string | null,"address_reveal_hours"?: number,"categories"?: (string)[],"contact_preference"?: string,"cover_photo_id"?: string | null,"created_at"?: string,"description"?: string | null,"display_name"?: string | null,"first_hour_minutes"?: number,"fuzzed_center"?: unknown,"highlights"?: (string)[],"house_rules"?: string | null,"id"?: string,"large_item_pickup"?: string | null,"location"?: unknown,"owner_id"?: string,"parking_notes"?: string | null,"payment_methods"?: (string)[],"postcode"?: string | null,"pricing_style"?: string | null,"published_at"?: string | null,"review_message"?: string | null,"sale_type"?: string | null,"search_tsv"?: never,"slug"?: string | null,"state"?: string | null,"status"?: string,"street"?: string | null,"submitted_at"?: string | null,"suburb"?: string | null,"timezone"?: string,"title"?: string | null,"trailer_needed"?: boolean,"updated_at"?: string,"wet_weather"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_cover_photo_fk"
      columns: ["cover_photo_id"]
isOneToOne: false
      referencedRelation: "sale_photos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_sales": {
                  Row: {
                    "created_at": string,"sale_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"sale_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"sale_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_sales_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "public_sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_sales_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_sales_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"seller_profiles": {
                  Row: {
                    "card_postal_address": Json | null,"card_recipient_name": string | null,"care_card_opt_in": boolean | null,"concierge_preferred_time": string | null,"concierge_requested": boolean,"created_at": string,"helpers_expected": boolean | null,"loved_one_first_name": string | null,"marketing_opt_out": boolean,"move_in_date": string | null,"onboarding_completed_at": string | null,"reason_other": string | null,"sale_postcode": string | null,"sale_reason": string | null,"sale_suburb": string | null,"sale_timing": string | null,"seller_mode": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card_postal_address"?: Json | null,"card_recipient_name"?: string | null,"care_card_opt_in"?: boolean | null,"concierge_preferred_time"?: string | null,"concierge_requested"?: boolean,"created_at"?: string,"helpers_expected"?: boolean | null,"loved_one_first_name"?: string | null,"marketing_opt_out"?: boolean,"move_in_date"?: string | null,"onboarding_completed_at"?: string | null,"reason_other"?: string | null,"sale_postcode"?: string | null,"sale_reason"?: string | null,"sale_suburb"?: string | null,"sale_timing"?: string | null,"seller_mode"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "card_postal_address"?: Json | null,"card_recipient_name"?: string | null,"care_card_opt_in"?: boolean | null,"concierge_preferred_time"?: string | null,"concierge_requested"?: boolean,"created_at"?: string,"helpers_expected"?: boolean | null,"loved_one_first_name"?: string | null,"marketing_opt_out"?: boolean,"move_in_date"?: string | null,"onboarding_completed_at"?: string | null,"reason_other"?: string | null,"sale_postcode"?: string | null,"sale_reason"?: string | null,"sale_suburb"?: string | null,"sale_timing"?: string | null,"seller_mode"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seller_profiles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "public_sales": {
                  Row: {
                    "access_flags": (string)[],"access_notes": string | null,"address_reveal_hours": number,"address_revealed": boolean | null,"booked_entry": boolean | null,"categories": (string)[],"cover_path": string | null,"cover_photo_id": string | null,"days": Json | null,"description": string | null,"display_name": string | null,"first_day": string | null,"first_hour_minutes": number,"first_opens_at": string | null,"fuzzed_lat": number | null,"fuzzed_lng": number | null,"highlights": (string)[],"house_rules": string | null,"id": string,"is_owner": boolean | null,"large_item_pickup": string | null,"last_closes_at": string | null,"last_day": string | null,"lat": number | null,"lng": number | null,"members_hour": boolean | null,"parking_notes": string | null,"payment_methods": (string)[],"phase": string | null,"photo_count": number | null,"postcode": string | null,"pricing_style": string | null,"published_at": string | null,"reveal_at": string | null,"sale_type": string | null,"slug": string | null,"state": string | null,"street": string | null,"suburb": string | null,"timezone": string,"title": string | null,"trailer_needed": boolean,"walk_ins": boolean | null,"wet_weather": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "sales_cover_photo_fk"
      columns: ["cover_photo_id"]
isOneToOne: false
      referencedRelation: "sale_photos"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "add_business_days":
{ Args: { "n": number,"start_date": string }; Returns: string
                           },
"all_short":
{ Args: { "arr": (string)[],"max_len": number }; Returns: boolean
                           },
"can_read_sale":
{ Args: { "p_sale_id": string }; Returns: boolean
                           },
"get_setting":
{ Args: { "setting_key": string }; Returns: Json
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_public_sale":
{ Args: { "p_sale_id": string }; Returns: boolean
                           },
"local_today":
{ Args: { "tz"?: string }; Returns: string
                           },
"member_tier":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"owns_editable_sale":
{ Args: { "p_sale_id": string }; Returns: boolean
                           },
"public_sale_photos":
{ Args: { "p_sale_id": string }; Returns: {
              "alt_text": string,"height": number,"id": string,"is_cover": boolean,"storage_path": string,"width": number
            }[]
                           },
"review_sale":
{ Args: { "p_action": string,"p_checklist": Json,"p_message": string,"p_sale_id": string }; Returns: {
              "access_flags": (string)[],
"access_notes": string | null,
"address_reveal_hours": number,
"categories": (string)[],
"contact_preference": string,
"cover_photo_id": string | null,
"created_at": string,
"description": string | null,
"display_name": string | null,
"first_hour_minutes": number,
"fuzzed_center": unknown,
"highlights": (string)[],
"house_rules": string | null,
"id": string,
"large_item_pickup": string | null,
"location": unknown,
"owner_id": string,
"parking_notes": string | null,
"payment_methods": (string)[],
"postcode": string | null,
"pricing_style": string | null,
"published_at": string | null,
"review_message": string | null,
"sale_type": string | null,
"search_tsv": unknown,
"slug": string | null,
"state": string | null,
"status": string,
"street": string | null,
"submitted_at": string | null,
"suburb": string | null,
"timezone": string,
"title": string | null,
"trailer_needed": boolean,
"updated_at": string,
"wet_weather": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "sales"
        isOneToOne: true
        isSetofReturn: false
      } },
"sale_coordinates":
{ Args: { "p_sale_id": string }; Returns: {
              "fuzzed_lat": number,"fuzzed_lng": number,"lat": number,"lng": number
            }[]
                           },
"sale_is_editable":
{ Args: { "sale_status": string }; Returns: boolean
                           },
"sale_missing_fields":
{ Args: { "p_sale_id": string }; Returns: (string)[]
                           },
"sale_slug":
{ Args: { "p_id": string,"p_suburb": string,"p_title": string }; Returns: string
                           },
"save_sale_days":
{ Args: { "p_days": Json,"p_sale_id": string }; Returns: undefined
                           },
"save_sale_entry":
{ Args: { "p_days": Json,"p_first_hour_minutes": number,"p_sale_id": string }; Returns: undefined
                           },
"search_sales":
{ Args: { "p_access"?: (string)[],"p_booked_entry"?: boolean,"p_categories"?: (string)[],"p_from"?: string,"p_lat"?: number,"p_limit"?: number,"p_lng"?: number,"p_offset"?: number,"p_open_now"?: boolean,"p_payment"?: (string)[],"p_q"?: string,"p_radius_km"?: number,"p_sort"?: string,"p_to"?: string,"p_types"?: (string)[],"p_walk_ins"?: boolean }; Returns: {
              "distance_km": number,"rank": number,"sale_id": string
            }[]
                           },
"submit_sale_for_review":
{ Args: { "p_sale_id": string }; Returns: (string)[]
                           },
"text_array_to_string":
{ Args: { "arr": (string)[] }; Returns: string
                           },
"withdraw_sale_from_review":
{ Args: { "p_sale_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
