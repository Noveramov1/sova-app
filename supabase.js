/* SOVA Supabase connection.
   The publishable key is designed for browser use. Keep secret/service-role keys out of this file. */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://esbmvwqiyvcndohkponr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_FZq-2PGAdKsHdTFucynK8w_EMlHOSsg";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

window.sovaSupabase = supabase;

const status = document.createElement("span");
status.textContent = "Cloud setup loaded";
status.setAttribute("aria-label", "SOVA cloud client loaded; sign-in and sync are not enabled yet");
status.style.cssText = "display:inline-flex;align-items:center;gap:7px;padding:8px 12px;border:1px solid #d9e3dc;border-radius:30px;background:#edf3ee;color:#496657;font:600 10px 'DM Sans',sans-serif";
const top = document.querySelector(".top");
if (top) top.append(status);

console.info("SOVA Supabase client initialized. Authentication and cloud sync are not enabled yet.");
