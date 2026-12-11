import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

function parseJson(t: string) {
  const s = t.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try { return JSON.parse(s); } catch { /* segue */ }
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch { /* segue */ } }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const { data: u } = await admin.auth.getUser(jwt);
    const email = u?.user?.email?.toLowerCase();
    if (!email) return json({ erro: "sem_login" }, 401);
    const { data: m } = await admin.from("membros").select("pessoa").ilike("email", email).maybeSingle();
    if (!m) return json({ erro: "sem_acesso" }, 403);

    const key = Deno.env.get("GEMINI_API_KEY");
    if (!key) return json({ erro: "sem_chave" }, 503);

    const body = await req.json().catch(() => ({}));
    const prompt = String(body.prompt ?? "");
    if (!prompt || prompt.length > 60000) return json({ erro: "pedido_invalido" }, 400);

    const { data: cfgRows } = await admin.from("config").select("k,v").in("k", ["gemini_model", "ia_limite_dia"]);
    const cfg = Object.fromEntries((cfgRows ?? []).map((r) => [r.k, r.v]));
    const model = cfg.gemini_model || "gemini-3.8-flash";
    const limite = Number(cfg.ia_limite_dia || 80);

    const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const { data: uso } = await admin.from("ia_uso").select("n").eq("pessoa", m.pessoa).eq("dia", dia).maybeSingle();
    if ((uso?.n ?? 0) >= limite) return json({ erro: "limite_diario" }, 429);
    await admin.from("ia_uso").upsert({ pessoa: m.pessoa, dia, n: (uso?.n ?? 0) + 1 });

    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.3, maxOutputTokens: 4096 },
      }),
    });
    const raw = await r.text();
    if (!r.ok) {
      console.error("gemini", r.status, raw.slice(0, 500));
      return json({ erro: r.status === 429 ? "gemini_limite" : r.status === 400 || r.status === 403 ? "gemini_chave" : "gemini_falhou", status: r.status }, 502);
    }
    const g = JSON.parse(raw);
    const text = (g?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
    const data = parseJson(text);
    if (!data) return json({ erro: "resposta_invalida" }, 502);
    return json({ ok: true, data });
  } catch (e) {
    console.error(e);
    return json({ erro: "interno" }, 500);
  }
});
