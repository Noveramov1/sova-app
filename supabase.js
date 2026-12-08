/* SOVA authentication and cloud workspace sync.
   Only the Supabase publishable key belongs in browser code. */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://esbmvwqiyvcndohkponr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_FZq-2PGAdKsHdTFucynK8w_EMlHOSsg";
const DATA_KEY = "sova-data-v1";
const OWNER_KEY = "sova-cloud-owner-v1";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
window.sovaSupabase = supabase;

const style = document.createElement("style");
style.textContent = `
  body.sova-auth-locked .layout{visibility:hidden}
  #sovaAuth{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 80% 10%,#c9aa7322,transparent 38%),linear-gradient(135deg,#f5f3ee,#e9e8e3);font-family:"DM Sans",sans-serif;color:#26313b}
  #sovaAuth[hidden]{display:none}
  .sova-auth-card{width:min(440px,100%);padding:38px;background:#fffefa;border:1px solid #e5e1d9;border-radius:22px;box-shadow:0 24px 80px #26313b1c}
  .sova-auth-brand{font:30px "Playfair Display",serif;letter-spacing:3px;margin-bottom:30px}
  .sova-auth-brand span{display:inline-grid;place-items:center;width:42px;height:42px;border:1px solid #c9aa73;border-radius:14px 14px 14px 5px;color:#b99a63;margin-right:9px}
  .sova-auth-card h1{font:38px/1.08 "Playfair Display",serif;margin:0 0 9px}
  .sova-auth-muted{color:#818b94;font-size:12px;line-height:1.65}
  .sova-auth-card label{display:block;margin:17px 0 0;color:#68747e;font-size:11px}
  .sova-auth-card input{display:block;width:100%;margin-top:7px;padding:13px;border:1px solid #dedbd3;border-radius:10px;background:white;font:13px "DM Sans",sans-serif;color:#26313b}
  .sova-auth-card input:focus{outline:0;border-color:#aeb9c4;box-shadow:0 0 0 3px #aeb9c426}
  .sova-auth-submit{width:100%;margin-top:22px;padding:14px;border:0;border-radius:10px;background:linear-gradient(130deg,#293a50,#1c293a);color:white;font:600 12px "DM Sans";cursor:pointer}
  .sova-auth-submit:disabled{opacity:.6;cursor:wait}
  .sova-auth-switch{margin-top:18px;text-align:center;font-size:11px;color:#818b94}
  .sova-auth-switch button{border:0;background:none;color:#34485e;font:700 11px "DM Sans";cursor:pointer;text-decoration:underline}
  #sovaAuthMessage{min-height:20px;margin:13px 0 0;font-size:11px;line-height:1.5;color:#704354}
  .sova-auth-foot{margin-top:22px;padding-top:17px;border-top:1px solid #eeeae2;font-size:10px;line-height:1.6;color:#92999e}
  #sovaCloudStatus{display:inline-flex;align-items:center;margin-left:10px;padding:8px 12px;border:1px solid #d9e3dc;border-radius:30px;background:#edf3ee;color:#496657;font:600 10px "DM Sans",sans-serif}
  @media(max-width:480px){.sova-auth-card{padding:27px 22px}.sova-auth-card h1{font-size:33px}}
`;
document.head.append(style);

const auth = document.createElement("section");
auth.id = "sovaAuth";
auth.hidden = true;
auth.innerHTML = `
  <div class="sova-auth-card">
    <div class="sova-auth-brand"><span>s</span>SOVA</div>
    <p class="eyebrow">YOUR SPACE, IN ORDER</p>
    <h1 id="sovaAuthTitle">Welcome to SOVA.</h1>
    <p class="sova-auth-muted" id="sovaAuthIntro">Create your account to keep your personal workspace with you.</p>
    <form id="sovaAuthForm">
      <label id="sovaNameWrap">Your name<input id="sovaAuthName" name="name" autocomplete="name" maxlength="80" placeholder="What should we call you?"></label>
      <label>Email address<input id="sovaAuthEmail" name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>
      <label>Password<input id="sovaAuthPassword" name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters"></label>
      <button class="sova-auth-submit" id="sovaAuthSubmit" type="submit">Create account</button>
    </form>
    <p id="sovaAuthMessage" role="status" aria-live="polite"></p>
    <div class="sova-auth-switch"><span id="sovaSwitchText">Already have an account?</span> <button id="sovaAuthSwitch" type="button">Sign in</button></div>
    <div class="sova-auth-foot">If you're under 18, ask a parent or guardian to help with account and email setup. Your SOVA workspace is stored securely in your account when cloud sync is active.</div>
  </div>`;
document.body.append(auth);

let mode = "signup", syncing = false, syncTimer = null, currentUserId = null;
const $ = id => document.getElementById(id);
const form = $("sovaAuthForm");
function showMessage(message, good=false) {
  $("sovaAuthMessage").textContent = message;
  $("sovaAuthMessage").style.color = good ? "#526d61" : "#704354";
}
function setMode(next) {
  mode = next;
  $("sovaAuthTitle").textContent = mode === "signup" ? "Welcome to SOVA." : "Welcome back.";
  $("sovaAuthIntro").textContent = mode === "signup"
    ? "Create your account to keep your personal workspace with you."
    : "Sign in to return to your SOVA workspace.";
  $("sovaNameWrap").hidden = mode !== "signup";
  $("sovaAuthPassword").autocomplete = mode === "signup" ? "new-password" : "current-password";
  $("sovaAuthPassword").value = "";
  $("sovaAuthSubmit").textContent = mode === "signup" ? "Create account" : "Sign in";
  $("sovaSwitchText").textContent = mode === "signup" ? "Already have an account?" : "New to SOVA?";
  $("sovaAuthSwitch").textContent = mode === "signup" ? "Sign in" : "Create account";
  showMessage("");
}
$("sovaAuthSwitch").addEventListener("click", () => setMode(mode === "signup" ? "signin" : "signup"));

function setCloudStatus(label) {
  let node = $("sovaCloudStatus");
  const top = document.querySelector(".top");
  if (!node && top) {
    node = document.createElement("span");
    node.id = "sovaCloudStatus";
    top.append(node);
  }
  if (node) node.textContent = label;
}
function readLocal() {
  try { return JSON.parse(localStorage.getItem(DATA_KEY) || "{}"); }
  catch { return {}; }
}
async function saveWorkspace() {
  if (!currentUserId || syncing) return;
  const { error } = await supabase.from("user_workspaces").upsert({
    user_id: currentUserId,
    data: readLocal(),
    updated_at: new Date().toISOString()
  }, { onConflict: "user_id" });
  if (error) {
    console.error("SOVA cloud save failed:", error.message);
    setCloudStatus("Cloud sync needs attention");
    return;
  }
  setCloudStatus("● Synced to cloud");
}
function scheduleSave() {
  if (!currentUserId || syncing) return;
  clearTimeout(syncTimer);
  setCloudStatus("Saving…");
  syncTimer = setTimeout(saveWorkspace, 700);
}
async function loadWorkspace(user) {
  syncing = true;
  currentUserId = user.id;
  setCloudStatus("Connecting…");
  const priorOwner = localStorage.getItem(OWNER_KEY);
  if (priorOwner && priorOwner !== user.id) localStorage.removeItem(DATA_KEY);

  const { data: row, error } = await supabase
    .from("user_workspaces").select("data").eq("user_id", user.id).maybeSingle();

  if (error) {
    syncing = false;
    setCloudStatus("Cloud setup incomplete");
    console.error("SOVA cloud load failed:", error.message);
    showMessage("Your account is signed in, but cloud storage needs one setup step. Ask your project owner to finish the database setup.");
    return;
  }

  if (row) {
    localStorage.setItem(DATA_KEY, JSON.stringify(row.data || {}));
    window.dispatchEvent(new Event("sova-data-updated"));
  } else {
    const initialData = readLocal();
    const { error: insertError } = await supabase.from("user_workspaces").insert({
      user_id: user.id, data: initialData, updated_at: new Date().toISOString()
    });
    if (insertError) {
      syncing = false;
      setCloudStatus("Cloud sync needs attention");
      console.error("SOVA first cloud save failed:", insertError.message);
      showMessage("Your account is ready, but SOVA couldn't create its cloud workspace yet.");
      return;
    }
  }

  localStorage.setItem(OWNER_KEY, user.id);
  syncing = false;
  setCloudStatus("● Synced to cloud");
  showMessage("");
}
function setSignedIn(session) {
  const signedIn = !!session;
  document.body.classList.toggle("sova-auth-locked", !signedIn);
  auth.hidden = signedIn;
  if (!signedIn) {
    currentUserId = null;
    clearTimeout(syncTimer);
    $("sovaSignOut")?.remove();
    setCloudStatus("Signed out");
    return;
  }
  if (!$("sovaSignOut")) {
    const button = document.createElement("button");
    button.id = "sovaSignOut";
    button.type = "button";
    button.textContent = "Sign out";
    button.style.cssText = "margin-left:10px;border:1px solid #dedbd3;border-radius:20px;padding:8px 12px;background:#fffefa;color:#34485e;font:600 10px 'DM Sans';cursor:pointer";
    button.addEventListener("click", async () => {
      button.disabled = true;
      await saveWorkspace();
      const { error } = await supabase.auth.signOut();
      if (error) { button.disabled = false; setCloudStatus("Sign out failed"); }
    });
    document.querySelector(".top")?.append(button);
  }
  if (session.user.id !== currentUserId) loadWorkspace(session.user);
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const email = $("sovaAuthEmail").value.trim();
  const password = $("sovaAuthPassword").value;
  const name = $("sovaAuthName").value.trim();
  const submit = $("sovaAuthSubmit");
  submit.disabled = true;
  submit.textContent = mode === "signup" ? "Creating account…" : "Signing in…";
  showMessage("");
  try {
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email, password, options: { data: { display_name: name } }
      });
      if (error) throw error;
      if (data.session) {
        showMessage("Account created. Opening your workspace…", true);
      } else {
        showMessage("Account created. Check your email for the confirmation link, then come back here to sign in.", true);
        setMode("signin");
        $("sovaAuthEmail").value = email;
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (error) {
    showMessage(error.message || "Something went wrong. Please try again.");
  } finally {
    submit.disabled = false;
    submit.textContent = mode === "signup" ? "Create account" : "Sign in";
  }
});

window.addEventListener("sova-data-updated", scheduleSave);
document.body.classList.add("sova-auth-locked");
auth.hidden = false;
const { data: initial } = await supabase.auth.getSession();
setSignedIn(initial.session);
supabase.auth.onAuthStateChange((_event, session) => {
  setSignedIn(session);
});

console.info("SOVA authentication and per-account cloud workspace sync initialized.");
