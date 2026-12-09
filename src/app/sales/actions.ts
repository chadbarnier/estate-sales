"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type SaveResult =
  { ok: true; saved: boolean } | { ok: false; error: string; signIn?: boolean; upgrade?: boolean };

/** Heart a sale, or un-heart it. RLS allows only public sales; a trigger applies the free-member limit. */
export async function setSaleSaved(saleId: string, save: boolean): Promise<SaveResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sign in to save sales.", signIn: true };
  if (!/^[0-9a-f-]{36}$/i.test(saleId)) return { ok: false, error: "We couldn't find that sale." };

  const supabase = await createClient();
  if (save) {
    const { error } = await supabase
      .from("saved_sales")
      .upsert({ user_id: user.id, sale_id: saleId }, { onConflict: "user_id,sale_id", ignoreDuplicates: true });
    if (error) {
      if (error.hint === "saved_sales_limit") {
        const limit = error.message.match(/\d+/)?.[0] ?? "3";
        return {
          ok: false,
          error: `You've saved ${limit} sales, the most for a free account. Remove one, or become a member for unlimited saves.`,
          upgrade: true,
        };
      }
      return { ok: false, error: "We couldn't save that sale. Please try again." };
    }
  } else {
    const { error } = await supabase.from("saved_sales").delete().eq("user_id", user.id).eq("sale_id", saleId);
    if (error) return { ok: false, error: "We couldn't remove that sale. Please try again." };
  }
  revalidatePath("/me/weekend");
  return { ok: true, saved: save };
}
