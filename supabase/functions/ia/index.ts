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

async function gemini(models: string[], key: string, body: unknown) {
  let last = { status: 0, raw: "", model: "" };
  for (const model of models) {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body),
      });
      const raw = await r.text();
      last = { status: r.status, raw, model };
      if (r.ok) return last;
      if (r.status !== 503 && r.status !== 429 && r.status !== 500 && r.status !== 404) return last;
      if (r.status === 404) break;
      await new Promise((ok) => setTimeout(ok, 700));
    }
  }
  return last;
}
const listaModelos = (v?: string) => (v || "gemini-3.8-flash,gemini-3.7-flash,gemini-3.5-flash").split(",").map((x) => x.trim()).filter(Boolean);

async function claude(models: string[], key: string, prompt: string, maxTokens = 2048) {
  let last = { status: 0, raw: "", model: "", text: "" };
  for (const model of models) {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] }),
      });
      const raw = await r.text();
      let text = "";
      if (r.ok) { try { text = (JSON.parse(raw).content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join(""); } catch { /* segue */ } }
      last = { status: r.status, raw, model, text };
      if (r.ok) return last;
      if (r.status === 404) break;
      if (r.status !== 529 && r.status !== 503 && r.status !== 500 && r.status !== 429) return last;
      await new Promise((ok) => setTimeout(ok, 900));
    }
  }
  return last;
}
const modelosClaude = (v?: string) => (v || "claude-haiku-5-5").split(",").map((x) => x.trim()).filter(Boolean);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.headers.get("x-diagnostico")) {
      const { data: c } = await admin.from("config").select("k,v").in("k", ["cron_secret", "gemini_model"]);
      const cf = Object.fromEntries((c ?? []).map((r) => [r.k, r.v]));
      if (req.headers.get("x-diagnostico") !== cf.cron_secret) return json({ erro: "proibido" }, 403);
      const ck = Deno.env.get("ANTHROPIC_API_KEY");
      if (ck) {
        const { data: cm } = await admin.from("config").select("v").eq("k", "claude_model").maybeSingle();
        const c2 = await claude(modelosClaude(cm?.v), ck, "Responda só com a palavra ok.", 50);
        return json({ provedor: "claude", temChave: true, model: c2.model, status: c2.status, resposta: (c2.text || c2.raw).slice(0, 300) });
      }
      const k = Deno.env.get("GEMINI_API_KEY");
      if (!k) return json({ temChave: false });
      const g = await gemini(listaModelos(cf.gemini_model), k, { contents: [{ role: "user", parts: [{ text: "Responda só com a palavra ok." }] }], generationConfig: { maxOutputTokens: 200 } });
      return json({ temChave: true, model: g.model, status: g.status, resposta: g.raw.slice(0, 400) });
    }
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const { data: u } = await admin.auth.getUser(jwt);
    const email = u?.user?.email?.toLowerCase();
    if (!email) return json({ erro: "sem_login" }, 401);
    const { data: m } = await admin.from("membros").select("pessoa").ilike("email", email).maybeSingle();
    if (!m) return json({ erro: "sem_acesso" }, 403);

    const ckey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ckey) return json({ erro: "sem_chave" }, 503);

    const body = await req.json().catch(() => ({}));
    const prompt = String(body.prompt ?? "");
    if (!prompt || prompt.length > 60000) return json({ erro: "pedido_invalido" }, 400);

    const { data: cfgRows } = await admin.from("config").select("k,v").in("k", ["claude_model", "ia_limite_dia"]);
    const cfg = Object.fromEntries((cfgRows ?? []).map((r) => [r.k, r.v]));
    const limite = Number(cfg.ia_limite_dia || 80);

    const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const { data: uso } = await admin.from("ia_uso").select("n").eq("pessoa", m.pessoa).eq("dia", dia).maybeSingle();
    if ((uso?.n ?? 0) >= limite) return json({ erro: "limite_diario" }, 429);
    await admin.from("ia_uso").upsert({ pessoa: m.pessoa, dia, n: (uso?.n ?? 0) + 1 });

    const res = await claude(modelosClaude(cfg.claude_model), ckey, prompt);
    if (res.status !== 200) {
      console.error("claude", res.model, res.status, res.raw.slice(0, 500));
      return json({ erro: res.status === 429 || res.status === 529 || res.status === 503 ? "ia_ocupada" : res.status === 401 || res.status === 403 ? "ia_chave" : res.status === 400 && /credit/i.test(res.raw) ? "ia_sem_credito" : "ia_falhou", status: res.status }, 502);
    }
    const text = res.text;
    const data = parseJson(text);
    if (!data) return json({ erro: "resposta_invalida" }, 502);
    return json({ ok: true, data });
  } catch (e) {
    console.error(e);
    return json({ erro: "interno" }, 500);
  }
});
