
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
                },"billing_customers": {
                  Row: {
                    "created_at": string,"customer_id": string,"provider": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": string,"provider": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string,"provider"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "billing_customers_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"billing_events": {
                  Row: {
                    "error": string | null,"event_created_at": string,"id": string,"processed_at": string | null,"provider": string,"received_at": string,"subscription_ref": string | null,"type": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "error"?: string | null,"event_created_at": string,"id": string,"processed_at"?: string | null,"provider": string,"received_at"?: string,"subscription_ref"?: string | null,"type": string,"user_id"?: string | null
                  }
                  Update: {
                    "error"?: string | null,"event_created_at"?: string,"id"?: string,"processed_at"?: string | null,"provider"?: string,"received_at"?: string,"subscription_ref"?: string | null,"type"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "billing_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"billing_payments": {
                  Row: {
                    "amount_cents": number,"charge_id": string | null,"created_at": string,"currency": string,"id": string,"invoice_id": string,"paid_at": string | null,"plan": string | null,"provider": string,"reason": string,"refunded_cents": number,"status": string,"subscription_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"charge_id"?: string | null,"created_at"?: string,"currency"?: string,"id"?: string,"invoice_id": string,"paid_at"?: string | null,"plan"?: string | null,"provider": string,"reason": string,"refunded_cents"?: number,"status": string,"subscription_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "amount_cents"?: number,"charge_id"?: string | null,"created_at"?: string,"currency"?: string,"id"?: string,"invoice_id"?: string,"paid_at"?: string | null,"plan"?: string | null,"provider"?: string,"reason"?: string,"refunded_cents"?: number,"status"?: string,"subscription_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "billing_payments_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "my_subscription"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "billing_payments_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "billing_payments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"billing_refunds": {
                  Row: {
                    "admin_id": string | null,"amount_cents": number,"created_at": string,"ended_membership": boolean,"id": string,"payment_id": string,"provider_refund_id": string | null,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_id"?: string | null,"amount_cents": number,"created_at"?: string,"ended_membership"?: boolean,"id"?: string,"payment_id": string,"provider_refund_id"?: string | null,"reason": string
                  }
                  Update: {
                    "admin_id"?: string | null,"amount_cents"?: number,"created_at"?: string,"ended_membership"?: boolean,"id"?: string,"payment_id"?: string,"provider_refund_id"?: string | null,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "billing_refunds_admin_id_fkey"
      columns: ["admin_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "billing_refunds_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "billing_payments"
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
                },"fake_billing_objects": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"id": string,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data": NonNullable<Json>,"id": string,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"item_photos": {
                  Row: {
                    "created_at": string,"height": number,"id": string,"item_id": string,"sort": number,"storage_path": string,"thumb_path": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"height": number,"id"?: string,"item_id": string,"sort"?: number,"storage_path": string,"thumb_path": string,"width": number
                  }
                  Update: {
                    "created_at"?: string,"height"?: number,"id"?: string,"item_id"?: string,"sort"?: number,"storage_path"?: string,"thumb_path"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_photos_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_photos_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "public_items"
      referencedColumns: ["id"]
    }
                  ]
                },"items": {
                  Row: {
                    "category": string | null,"condition": string | null,"created_at": string,"created_by": string | null,"description": string | null,"dimensions": string | null,"id": string,"keep_note": string | null,"make_offer": boolean,"price_cents": number | null,"public_label": string | null,"published_at": string | null,"room_id": string | null,"sale_id": string,"search_tsv": unknown,"sort": number,"status": string,"tag": string | null,"title": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"condition"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"dimensions"?: string | null,"id"?: string,"keep_note"?: string | null,"make_offer"?: boolean,"price_cents"?: number | null,"public_label"?: string | null,"published_at"?: string | null,"room_id"?: string | null,"sale_id": string,"search_tsv"?: never,"sort"?: number,"status"?: string,"tag"?: string | null,"title"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string | null,"condition"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"dimensions"?: string | null,"id"?: string,"keep_note"?: string | null,"make_offer"?: boolean,"price_cents"?: number | null,"public_label"?: string | null,"published_at"?: string | null,"room_id"?: string | null,"sale_id"?: string,"search_tsv"?: never,"sort"?: number,"status"?: string,"tag"?: string | null,"title"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "items_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "items_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "sale_rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "items_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "public_sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "items_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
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
                    "booking_blocked_until": string | null,"created_at": string,"display_name": string | null,"founding_offer_seen_at": string | null,"home_point": unknown,"home_suburb": string | null,"id": string,"mobile": string | null,"mobile_verified": boolean,"role": string,"strikes": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_blocked_until"?: string | null,"created_at"?: string,"display_name"?: string | null,"founding_offer_seen_at"?: string | null,"home_point"?: unknown,"home_suburb"?: string | null,"id": string,"mobile"?: string | null,"mobile_verified"?: boolean,"role"?: string,"strikes"?: number,"updated_at"?: string
                  }
                  Update: {
                    "booking_blocked_until"?: string | null,"created_at"?: string,"display_name"?: string | null,"founding_offer_seen_at"?: string | null,"home_point"?: unknown,"home_suburb"?: string | null,"id"?: string,"mobile"?: string | null,"mobile_verified"?: boolean,"role"?: string,"strikes"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"promo_codes": {
                  Row: {
                    "active": boolean,"code": string,"created_at": string,"created_by": string | null,"expires_on": string,"free_months": number,"id": string,"kind": string,"max_uses": number | null,"note": string | null,"partner_id": string | null,"sale_id": string | null,"uses": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"code": string,"created_at"?: string,"created_by"?: string | null,"expires_on": string,"free_months": number,"id"?: string,"kind"?: string,"max_uses"?: number | null,"note"?: string | null,"partner_id"?: string | null,"sale_id"?: string | null,"uses"?: number
                  }
                  Update: {
                    "active"?: boolean,"code"?: string,"created_at"?: string,"created_by"?: string | null,"expires_on"?: string,"free_months"?: number,"id"?: string,"kind"?: string,"max_uses"?: number | null,"note"?: string | null,"partner_id"?: string | null,"sale_id"?: string | null,"uses"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "promo_codes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promo_codes_partner_id_fkey"
      columns: ["partner_id"]
isOneToOne: false
      referencedRelation: "referral_partners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promo_codes_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "public_sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promo_codes_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"promo_redemptions": {
                  Row: {
                    "created_at": string,"id": string,"promo_code_id": string,"subscription_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"promo_code_id": string,"subscription_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"promo_code_id"?: string,"subscription_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "promo_redemptions_promo_code_id_fkey"
      columns: ["promo_code_id"]
isOneToOne: false
      referencedRelation: "promo_codes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promo_redemptions_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "my_subscription"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promo_redemptions_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promo_redemptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"referral_partners": {
                  Row: {
                    "code": string | null,"contact": string | null,"created_at": string,"id": string,"name": string,"type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"contact"?: string | null,"created_at"?: string,"id"?: string,"name": string,"type"?: string | null
                  }
                  Update: {
                    "code"?: string | null,"contact"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"type"?: string | null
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
                },"sale_helpers": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"expires_at": string | null,"invited_by": string | null,"invited_email": string,"sale_id": string,"status": string,"token_hash": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"expires_at"?: string | null,"invited_by"?: string | null,"invited_email": string,"sale_id": string,"status"?: string,"token_hash"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"expires_at"?: string | null,"invited_by"?: string | null,"invited_email"?: string,"sale_id"?: string,"status"?: string,"token_hash"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_helpers_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_helpers_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "public_sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_helpers_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_helpers_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_photos": {
                  Row: {
                    "alt_text": string | null,"created_at": string,"height": number,"id": string,"room_id": string | null,"sale_id": string,"sort": number,"storage_path": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "alt_text"?: string | null,"created_at"?: string,"height": number,"id"?: string,"room_id"?: string | null,"sale_id": string,"sort"?: number,"storage_path": string,"width": number
                  }
                  Update: {
                    "alt_text"?: string | null,"created_at"?: string,"height"?: number,"id"?: string,"room_id"?: string | null,"sale_id"?: string,"sort"?: number,"storage_path"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_photos_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "sale_rooms"
      referencedColumns: ["id"]
    },{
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
                },"sale_rooms": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"name": string,"sale_id": string,"sort": number,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"name": string,"sale_id": string,"sort"?: number,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"name"?: string,"sale_id"?: string,"sort"?: number,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_rooms_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "public_sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_rooms_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"sales": {
                  Row: {
                    "access_flags": (string)[],"access_notes": string | null,"address_reveal_hours": number,"bundle_deals": boolean,"categories": (string)[],"contact_preference": string,"cover_photo_id": string | null,"created_at": string,"description": string | null,"display_name": string | null,"fill_a_bag_cents": number | null,"first_hour_minutes": number,"fuzzed_center": unknown,"highlights": (string)[],"house_rules": string | null,"id": string,"large_item_pickup": string | null,"last_hour_discount_pct": number,"location": unknown,"offers_welcome": boolean,"owner_id": string,"parking_notes": string | null,"payment_methods": (string)[],"postcode": string | null,"price_cap_cents": number | null,"pricing_style": string | null,"published_at": string | null,"review_message": string | null,"sale_type": string | null,"search_tsv": unknown,"slug": string | null,"state": string | null,"status": string,"street": string | null,"submitted_at": string | null,"suburb": string | null,"timezone": string,"title": string | null,"trailer_needed": boolean,"updated_at": string,"wet_weather": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "access_flags"?: (string)[],"access_notes"?: string | null,"address_reveal_hours"?: number,"bundle_deals"?: boolean,"categories"?: (string)[],"contact_preference"?: string,"cover_photo_id"?: string | null,"created_at"?: string,"description"?: string | null,"display_name"?: string | null,"fill_a_bag_cents"?: number | null,"first_hour_minutes"?: number,"fuzzed_center"?: unknown,"highlights"?: (string)[],"house_rules"?: string | null,"id"?: string,"large_item_pickup"?: string | null,"last_hour_discount_pct"?: number,"location"?: unknown,"offers_welcome"?: boolean,"owner_id": string,"parking_notes"?: string | null,"payment_methods"?: (string)[],"postcode"?: string | null,"price_cap_cents"?: number | null,"pricing_style"?: string | null,"published_at"?: string | null,"review_message"?: string | null,"sale_type"?: string | null,"search_tsv"?: never,"slug"?: string | null,"state"?: string | null,"status"?: string,"street"?: string | null,"submitted_at"?: string | null,"suburb"?: string | null,"timezone"?: string,"title"?: string | null,"trailer_needed"?: boolean,"updated_at"?: string,"wet_weather"?: string | null
                  }
                  Update: {
                    "access_flags"?: (string)[],"access_notes"?: string | null,"address_reveal_hours"?: number,"bundle_deals"?: boolean,"categories"?: (string)[],"contact_preference"?: string,"cover_photo_id"?: string | null,"created_at"?: string,"description"?: string | null,"display_name"?: string | null,"fill_a_bag_cents"?: number | null,"first_hour_minutes"?: number,"fuzzed_center"?: unknown,"highlights"?: (string)[],"house_rules"?: string | null,"id"?: string,"large_item_pickup"?: string | null,"last_hour_discount_pct"?: number,"location"?: unknown,"offers_welcome"?: boolean,"owner_id"?: string,"parking_notes"?: string | null,"payment_methods"?: (string)[],"postcode"?: string | null,"price_cap_cents"?: number | null,"pricing_style"?: string | null,"published_at"?: string | null,"review_message"?: string | null,"sale_type"?: string | null,"search_tsv"?: never,"slug"?: string | null,"state"?: string | null,"status"?: string,"street"?: string | null,"submitted_at"?: string | null,"suburb"?: string | null,"timezone"?: string,"title"?: string | null,"trailer_needed"?: boolean,"updated_at"?: string,"wet_weather"?: string | null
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
                },"subscriptions": {
                  Row: {
                    "cancel_at_period_end": boolean,"canceled_at": string | null,"card_brand": string | null,"card_fingerprint_hash": string | null,"card_last4": string | null,"created_at": string,"current_period_end": string | null,"current_period_start": string | null,"ended_at": string | null,"grace_until": string | null,"id": string,"last_event_at": string,"plan": string | null,"promo_code_id": string | null,"provider": string,"status": string,"stripe_customer_id": string,"stripe_subscription_id": string,"trial_end": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_at_period_end"?: boolean,"canceled_at"?: string | null,"card_brand"?: string | null,"card_fingerprint_hash"?: string | null,"card_last4"?: string | null,"created_at"?: string,"current_period_end"?: string | null,"current_period_start"?: string | null,"ended_at"?: string | null,"grace_until"?: string | null,"id"?: string,"last_event_at": string,"plan"?: string | null,"promo_code_id"?: string | null,"provider": string,"status": string,"stripe_customer_id": string,"stripe_subscription_id": string,"trial_end"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "cancel_at_period_end"?: boolean,"canceled_at"?: string | null,"card_brand"?: string | null,"card_fingerprint_hash"?: string | null,"card_last4"?: string | null,"created_at"?: string,"current_period_end"?: string | null,"current_period_start"?: string | null,"ended_at"?: string | null,"grace_until"?: string | null,"id"?: string,"last_event_at"?: string,"plan"?: string | null,"promo_code_id"?: string | null,"provider"?: string,"status"?: string,"stripe_customer_id"?: string,"stripe_subscription_id"?: string,"trial_end"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_promo_code_id_fkey"
      columns: ["promo_code_id"]
isOneToOne: false
      referencedRelation: "promo_codes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"trial_claims": {
                  Row: {
                    "card_fingerprint_hash": string | null,"created_at": string,"id": string,"subscription_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card_fingerprint_hash"?: string | null,"created_at"?: string,"id"?: string,"subscription_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "card_fingerprint_hash"?: string | null,"created_at"?: string,"id"?: string,"subscription_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trial_claims_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "my_subscription"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trial_claims_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trial_claims_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "my_subscription": {
                  Row: {
                    "cancel_at_period_end": boolean,"canceled_at": string | null,"card_brand": string | null,"card_last4": string | null,"created_at": string,"current_period_end": string | null,"current_period_start": string | null,"ended_at": string | null,"grace_until": string | null,"id": string,"plan": string | null,"provider": string,"status": string,"trial_end": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"public_items": {
                  Row: {
                    "category": string | null,"condition": string | null,"description": string | null,"dimensions": string | null,"id": string,"listed_at": string | null,"make_offer": boolean,"photo_count": number | null,"price_cents": number | null,"room_id": string | null,"room_name": string | null,"sale_id": string,"sold": boolean | null,"sort": number,"tag": string | null,"thumb_path": string | null,"title": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "items_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "sale_rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "items_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "public_sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "items_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"public_sales": {
                  Row: {
                    "access_flags": (string)[],"access_notes": string | null,"address_reveal_hours": number,"address_revealed": boolean | null,"booked_entry": boolean | null,"bundle_deals": boolean,"categories": (string)[],"cover_path": string | null,"cover_photo_id": string | null,"days": Json | null,"description": string | null,"display_name": string | null,"fill_a_bag_cents": number | null,"first_day": string | null,"first_hour_minutes": number,"first_opens_at": string | null,"fuzzed_lat": number | null,"fuzzed_lng": number | null,"highlights": (string)[],"house_rules": string | null,"id": string,"is_owner": boolean | null,"item_count": number | null,"large_item_pickup": string | null,"last_closes_at": string | null,"last_day": string | null,"last_hour_discount_pct": number,"lat": number | null,"lng": number | null,"members_hour": boolean | null,"offers_welcome": boolean,"parking_notes": string | null,"payment_methods": (string)[],"phase": string | null,"photo_count": number | null,"postcode": string | null,"price_cap_cents": number | null,"pricing_style": string | null,"published_at": string | null,"reveal_at": string | null,"sale_type": string | null,"slug": string | null,"state": string | null,"street": string | null,"suburb": string | null,"timezone": string,"title": string | null,"trailer_needed": boolean,"walk_ins": boolean | null,"wet_weather": string | null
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
            "accept_helper_invite":
{ Args: { "p_token": string }; Returns: string
                           },
"add_business_days":
{ Args: { "n": number,"start_date": string }; Returns: string
                           },
"admin_find_user_by_email":
{ Args: { "p_email": string }; Returns: string
                           },
"all_short":
{ Args: { "arr": (string)[],"max_len": number }; Returns: boolean
                           },
"can_read_sale":
{ Args: { "p_sale_id": string }; Returns: boolean
                           },
"count_promo_use":
{ Args: { "p_promo_code_id": string }; Returns: undefined
                           },
"get_setting":
{ Args: { "setting_key": string }; Returns: Json
                           },
"helper_invite_preview":
{ Args: { "p_token": string }; Returns: {
              "expired": boolean,"inviter_name": string,"masked_email": string,"sale_id": string,"sale_title": string,"status": string
            }[]
                           },
"invite_helper":
{ Args: { "p_email": string,"p_sale_id": string,"p_token": string }; Returns: undefined
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_public_sale":
{ Args: { "p_sale_id": string }; Returns: boolean
                           },
"is_sale_family":
{ Args: { "p_sale_id": string }; Returns: boolean
                           },
"is_sale_helper":
{ Args: { "p_sale_id": string }; Returns: boolean
                           },
"is_sale_owner":
{ Args: { "p_sale_id": string }; Returns: boolean
                           },
"item_sale_id":
{ Args: { "p_item_id": string }; Returns: string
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
"public_catalogue_summary":
{ Args: { "p_sale_id": string }; Returns: {
              "category": string,"item_count": number
            }[]
                           },
"public_item_photos":
{ Args: { "p_item_id": string }; Returns: {
              "height": number,"id": string,"storage_path": string,"thumb_path": string,"width": number
            }[]
                           },
"public_rooms":
{ Args: { "p_sale_id": string }; Returns: {
              "id": string,"kind": string,"name": string,"not_for_sale": (string)[],"photo_count": number,"sort": number
            }[]
                           },
"public_sale_photos":
{ Args: { "p_sale_id": string }; Returns: {
              "alt_text": string,"height": number,"id": string,"is_cover": boolean,"room_id": string,"storage_path": string,"width": number
            }[]
                           },
"remove_helper":
{ Args: { "p_email": string,"p_sale_id": string }; Returns: undefined
                           },
"review_sale":
{ Args: { "p_action": string,"p_checklist": Json,"p_message": string,"p_sale_id": string }; Returns: {
              "access_flags": (string)[],
"access_notes": string | null,
"address_reveal_hours": number,
"bundle_deals": boolean,
"categories": (string)[],
"contact_preference": string,
"cover_photo_id": string | null,
"created_at": string,
"description": string | null,
"display_name": string | null,
"fill_a_bag_cents": number | null,
"first_hour_minutes": number,
"fuzzed_center": unknown,
"highlights": (string)[],
"house_rules": string | null,
"id": string,
"large_item_pickup": string | null,
"last_hour_discount_pct": number,
"location": unknown,
"offers_welcome": boolean,
"owner_id": string,
"parking_notes": string | null,
"payment_methods": (string)[],
"postcode": string | null,
"price_cap_cents": number | null,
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
"sale_family_info":
{ Args: { "p_sale_id": string }; Returns: {
              "is_owner": boolean,"owner_name": string,"seller_mode": string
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
"search_items":
{ Args: { "p_categories"?: (string)[],"p_lat"?: number,"p_limit"?: number,"p_lng"?: number,"p_offset"?: number,"p_q"?: string,"p_radius_km"?: number }; Returns: {
              "distance_km": number,"item_id": string,"rank": number,"sale_id": string
            }[]
                           },
"search_sales":
{ Args: { "p_access"?: (string)[],"p_booked_entry"?: boolean,"p_categories"?: (string)[],"p_from"?: string,"p_has_items"?: boolean,"p_lat"?: number,"p_limit"?: number,"p_lng"?: number,"p_offset"?: number,"p_open_now"?: boolean,"p_payment"?: (string)[],"p_q"?: string,"p_radius_km"?: number,"p_sort"?: string,"p_to"?: string,"p_types"?: (string)[],"p_walk_ins"?: boolean }; Returns: {
              "distance_km": number,"rank": number,"sale_id": string
            }[]
                           },
"setting_int":
{ Args: { "p_default": number,"p_key": string }; Returns: number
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
