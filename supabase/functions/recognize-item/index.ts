import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json({ error: "Please sign in before using SOVA AI." }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ??
      JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}").default;
    if (!supabaseUrl || !publishableKey) {
      return json({ error: "SOVA AI is not configured yet." }, 503);
    }

    const supabase = createClient(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return json({ error: "Your session has expired. Please sign in again." }, 401);
    }

    const body = await req.json();
    const imageBase64 = body?.imageBase64;
    const mimeType = body?.mimeType;
    if (typeof imageBase64 !== "string" || !["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
      return json({ error: "Please upload a JPG, PNG or WebP image." }, 400);
    }
    const cleanBase64 = imageBase64.replace(/^data:image\\/(jpeg|png|webp);base64,/, "");
    if (cleanBase64.length > 7_000_000) {
      return json({ error: "That image is too large. Please choose an image under 5 MB." }, 413);
    }

    const aiKey = Deno.env.get("OPENAI_API_KEY");
    if (!aiKey) {
      return json({ error: "The SOVA AI service still needs to be connected by the project owner." }, 503);
    }

    const model = Deno.env.get("SOVA_AI_MODEL") || "gpt-4o-mini";
    const aiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${aiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: "You are SOVA's household inventory assistant. Identify only what is reasonably visible. Never guess an expiry date. Return valid JSON with keys: item_name (string), category (one of Food, Skincare, Household, School, Clothing, Electronics, Other), suggested_space (string), description (string), expiry_relevant (boolean), expiry_date_visible (string or null), confidence (number from 0 to 1), and notes (string). If uncertain, say so in notes. Do not infer personal traits or identify people.",
          },
          {
            role: "user",
            content: [
              { type: "text", text: "Identify this household or personal inventory item for SOVA. Suggest the most suitable category and storage space. Only report an expiry date if it is clearly readable in the image." },
              { type: "image_url", image_url: { url: `data:${mimeType};base64,${cleanBase64}`, detail: "low" } },
            ],
          },
        ],
      }),
    });

    const aiPayload = await aiResponse.json().catch(() => ({}));
    if (!aiResponse.ok) {
      console.error("SOVA AI provider error:", aiResponse.status, aiPayload?.error?.type || "unknown");
      return json({ error: "SOVA AI couldn't analyse that image right now. Please try again later." }, 502);
    }

    const raw = aiPayload?.choices?.[0]?.message?.content;
    if (typeof raw !== "string") return json({ error: "SOVA AI returned an unreadable result. Please try again." }, 502);

    let result: Record<string, unknown>;
    try {
      result = JSON.parse(raw);
    } catch {
      return json({ error: "SOVA AI returned an invalid result. Please try again." }, 502);
    }

    return json({ result, usage: { model } });
  } catch (error) {
    console.error("SOVA recognition error:", error instanceof Error ? error.message : "unknown");
    return json({ error: "Something went wrong while analysing the image." }, 500);
  }
});
