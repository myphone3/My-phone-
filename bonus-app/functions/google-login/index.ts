import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// Google sign-in for the bonus app. Google is connected to the store project; the phone signs in there and sends
// its access token here. We ask the store project who it belongs to, require a verified Google identity,
// and open a session for the bonus account with the same email. Existing accounts keep all their data.
const STORE = "https://iiaxizrezhczgutqijbe.supabase.co";
const STORE_KEY = "sb_publishable_GlpxeLkaiEs9zbILs_oeUg_HU5xMKfu";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body: { token?: string; name?: string; phone?: string; code?: string; solo?: boolean };
  try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const token = String(body.token || "");
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) || token.length > 8000) return json({ error: "bad_token" }, 401);

  const who = await fetch(`${STORE}/auth/v1/user`, { headers: { apikey: STORE_KEY, Authorization: `Bearer ${token}` } });
  if (!who.ok) return json({ error: "bad_token" }, 401);
  const user = await who.json();
  const google = (user.identities || []).find((i: { provider: string }) => i.provider === "google");
  const email = String(google?.identity_data?.email || "").trim().toLowerCase();
  if (!email || google.identity_data.email_verified !== true) return json({ error: "not_google" }, 403);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // generateLink creates missing users, so look the account up first
  let exists = false;
  for (let page = 1; !exists; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return json({ error: "failed" }, 500);
    exists = data.users.some((u) => (u.email || "").toLowerCase() === email);
    if (data.users.length < 1000) break;
  }

  if (!exists) {
    // New employee: same rules as the signup function (team code, name, phone)
    const name = String(body.name || "").trim().slice(0, 80);
    const phone = String(body.phone || "").trim().slice(0, 30);
    const code = String(body.code || "").trim().toUpperCase();
    if (body.solo === true && !code) {
      // A personal, empty account of their own, outside any team
      const { error } = await admin.auth.admin.createUser({ email, email_confirm: true });
      if (error) return json({ error: "failed" }, 500);
    } else {
    if (!code) return json({ error: "no_account", email }, 404);
    if (!name) return json({ error: "name_required" }, 400);
    if (phone.replace(/\D/g, "").length < 9) return json({ error: "bad_phone" }, 400);
    if (!/^[A-Z0-9]{6}$/.test(code)) return json({ error: "bad_code" }, 400);
    const { data: team, error: tErr } = await admin.from("teams").select("id").eq("join_code", code).maybeSingle();
    if (tErr) return json({ error: "not_ready" }, 503);
    if (!team) return json({ error: "bad_code" }, 400);
    const { data: created, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    if (error || !created?.user) return json({ error: "failed" }, 500);
    const uid = created.user.id;
    await admin.from("settings").upsert({ user_id: uid, name, my_phone: phone });
    const { error: mErr } = await admin.from("team_members").insert({ user_id: uid, team_id: team.id, role: "member" });
    if (mErr) return json({ error: "join_failed" }, 500);
    }
  }

  const { data: link, error: lErr } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (lErr || !link?.properties?.hashed_token) return json({ error: "failed" }, 500);
  const m = google.identity_data;
  return json({ hash: link.properties.hashed_token, email, name: m.full_name || m.name || "", avatar: m.avatar_url || m.picture || "" });
});
