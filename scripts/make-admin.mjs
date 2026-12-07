// Promote an existing account to admin. The person must have signed in at least once.
//   npm run make-admin -- someone@example.com
// Uses the service-role key from .env.local; run it only from a trusted machine.
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run make-admin -- <email>");
  process.exit(1);
}

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let user;
for (let page = 1; !user; page++) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (data.users.length < 1000) break;
}
if (!user) {
  console.error(`No account found for ${email}. Ask them to sign in once first.`);
  process.exit(1);
}

const { error } = await supabase.from("profiles").update({ role: "admin" }).eq("id", user.id);
if (error) throw error;
await supabase
  .from("admin_audit")
  .insert({ admin_id: null, action: "profile.make_admin", target: `profile:${user.id}`, data: { via: "cli" } });
console.log(`${email} is now an admin.`);
