/* SOVA authentication — browser-safe Supabase publishable key only. */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://esbmvwqiyvcndohkponr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_FZq-2PGAdKsHdTFucynK8w_EMlHOSsg";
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
    <div class="sova-auth-foot">If you're under 18, ask a parent or guardian to help with account and email setup. Your existing SOVA data remains saved on this device for now; cloud syncing is the next step.</div>
  </div>`;
document.body.append(auth);

let mode = "signup";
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

function setSignedIn(session) {
  const signedIn = !!session;
  document.body.classList.toggle("sova-auth-locked", !signedIn);
  auth.hidden = signedIn;
  const top = document.querySelector(".top");
  if (top && signedIn && !$("sovaSignOut")) {
    const button = document.createElement("button");
    button.id = "sovaSignOut";
    button.type = "button";
    button.textContent = "Sign out";
    button.style.cssText = "margin-left:10px;border:1px solid #dedbd3;border-radius:20px;padding:8px 12px;background:#fffefa;color:#34485e;font:600 10px 'DM Sans';cursor:pointer";
    button.addEventListener("click", async () => {
      const { error } = await supabase.auth.signOut();
      if (error) console.error("SOVA sign-out error:", error.message);
    });
    top.append(button);
  }
  if (!signedIn) $("sovaSignOut")?.remove();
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

document.body.classList.add("sova-auth-locked");
auth.hidden = false;
const { data: initial } = await supabase.auth.getSession();
setSignedIn(initial.session);
supabase.auth.onAuthStateChange((_event, session) => setSignedIn(session));

console.info("SOVA authentication screen loaded. Data syncing is not enabled yet.");
