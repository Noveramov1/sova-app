/* SOVA AI — photo-based item recognition */
const AI_STYLE = document.createElement("style");
AI_STYLE.textContent = `
  #sovaAiDialog{width:min(560px,calc(100% - 24px));max-height:88vh;overflow:auto;border:1px solid #e7e3da;border-radius:18px;padding:25px;background:#fffefa;color:#29343c;box-shadow:0 25px 80px #18253630}
  #sovaAiDialog::backdrop{background:#1c2735a6;backdrop-filter:blur(3px)}
  .sova-ai-preview{width:100%;max-height:210px;object-fit:contain;background:#f1f1ed;border-radius:12px;margin:12px 0}
  .sova-ai-result{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:16px 0}
  .sova-ai-field{padding:12px;border:1px solid #ece9e2;border-radius:10px;background:#fbfaf7}
  .sova-ai-field small{display:block;color:#8a9296;font-size:9px;letter-spacing:1px;text-transform:uppercase;margin-bottom:6px}
  .sova-ai-field strong{font-size:12px;font-weight:600}
  .sova-ai-note{font-size:11px;line-height:1.6;color:#758087}
  .sova-ai-actions{display:flex;gap:9px;justify-content:flex-end;margin-top:18px}
  .sova-ai-actions button{min-height:38px}
  @media(max-width:480px){.sova-ai-result{grid-template-columns:1fr}}
`;
document.head.append(AI_STYLE);

const picker = document.createElement("input");
picker.type = "file";
picker.accept = "image/jpeg,image/png,image/webp";
picker.hidden = true;
picker.id = "sovaAiFile";
document.body.append(picker);

const dialog = document.createElement("dialog");
dialog.id = "sovaAiDialog";
dialog.innerHTML = `
  <p class="eyebrow">SOVA INTELLIGENCE</p>
  <h2 style="font:27px 'Playfair Display';margin:0 0 7px">Identify an item</h2>
  <p class="sub" id="sovaAiMessage">Choose a clear photo of one item.</p>
  <img class="sova-ai-preview" id="sovaAiPreview" alt="Selected item preview" hidden>
  <div id="sovaAiResults"></div>
  <div class="sova-ai-actions">
    <button class="btn secondary" type="button" id="sovaAiCancel">Close</button>
    <button class="btn" type="button" id="sovaAiUse" hidden>＋ Add to inventory</button>
  </div>`;
document.body.append(dialog);

const $ai = id => document.getElementById(id);
let latestSuggestion = null;

function showAiDialog() {
  latestSuggestion = null;
  $ai("sovaAiResults").innerHTML = "";
  $ai("sovaAiUse").hidden = true;
  $ai("sovaAiPreview").hidden = true;
  $ai("sovaAiMessage").textContent = "Choose a clear photo of one item.";
  dialog.showModal();
}
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Couldn't read that image."));
    reader.readAsDataURL(file);
  });
}
function safeDate(value) {
  if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return "";
  const d = new Date(value + "T00:00:00");
  return Number.isNaN(d.getTime()) ? "" : value;
}
function renderSuggestion(result) {
  latestSuggestion = result;
  const fields = [
    ["Item", result.item_name || "Not sure"],
    ["Category", result.category || "Other"],
    ["Suggested space", result.suggested_space || "Unassigned"],
    ["Expiry date visible", safeDate(result.expiry_date_visible) || "Not detected"],
  ];
  $ai("sovaAiResults").innerHTML = `
    <div class="sova-ai-result">${fields.map(([label,value]) => `
      <div class="sova-ai-field"><small>${label}</small><strong>${String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}</strong></div>
    `).join("")}</div>
    <p class="sova-ai-note">${String(result.description || "").replace(/[&<>]/g,"")} ${String(result.notes || "").replace(/[&<>]/g,"")}</p>
    <p class="sova-ai-note">AI suggestions can be wrong. Check the details before saving.</p>`;
  $ai("sovaAiUse").hidden = false;
}
async function analyse(file) {
  showAiDialog();
  $ai("sovaAiMessage").textContent = "Preparing your photo…";
  if (!file) return;
  if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
    $ai("sovaAiMessage").textContent = "Please choose a JPG, PNG or WebP image.";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    $ai("sovaAiMessage").textContent = "Please choose an image smaller than 5 MB.";
    return;
  }
  const previewUrl = URL.createObjectURL(file);
  $ai("sovaAiPreview").src = previewUrl;
  $ai("sovaAiPreview").hidden = false;
  try {
    const client = window.sovaSupabase;
    if (!client) throw new Error("SOVA's secure connection is still loading. Please try again in a moment.");
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData.session) throw new Error("Please sign in before using SOVA AI.");
    $ai("sovaAiMessage").textContent = "SOVA is examining your item…";
    const imageBase64 = await fileToBase64(file);
    const { data, error } = await client.functions.invoke("recognize-item", {
      body: { imageBase64, mimeType: file.type }
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    if (!data?.result) throw new Error("SOVA couldn't read the result. Please try again.");
    $ai("sovaAiMessage").textContent = "Here's what SOVA thinks it found:";
    renderSuggestion(data.result);
  } catch (error) {
    $ai("sovaAiMessage").textContent = error?.message || "SOVA couldn't analyse that photo. Please try again.";
  }
}
document.addEventListener("click", event => {
  if (event.target.closest("#aiIdentify")) picker.click();
});
picker.addEventListener("change", () => {
  const file = picker.files?.[0];
  if (file) analyse(file);
  picker.value = "";
});
$ai("sovaAiCancel").addEventListener("click", () => dialog.close());
$ai("sovaAiUse").addEventListener("click", () => {
  if (!latestSuggestion) return;
  const item = latestSuggestion;
  dialog.close();
  document.getElementById("newItem")?.click();
  const fields = document.getElementById("fields");
  if (!fields) return;
  const set = (name,value) => {
    const input = fields.querySelector(`[name="${name}"]`);
    if (input && value != null) input.value = value;
  };
  set("name", item.item_name || "");
  const allowed = ["Food","Skincare","Household","School","Clothing","Electronics","Other"];
  set("cat", allowed.includes(item.category) ? item.category : "Other");
  set("space", item.suggested_space || "");
  set("expiry", safeDate(item.expiry_date_visible));
});
document.getElementById("aiIdentify")?.addEventListener("click", showAiDialog);
