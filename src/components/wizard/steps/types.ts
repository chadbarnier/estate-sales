import type { SaleForEdit } from "@/lib/seller/data";
import type { SellerMode } from "@/lib/seller/copy";
import type { SellerProfile } from "@/lib/supabase/types";

export interface StepProps {
  data: SaleForEdit;
  mode: SellerMode;
  profile: SellerProfile | null;
}
