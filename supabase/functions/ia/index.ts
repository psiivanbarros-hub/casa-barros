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

// deno-lint-ignore no-explicit-any
async function claude(models: string[], key: string, prompt: string | any[], maxTokens = 800) {
  let last = { status: 0, raw: "", model: "", text: "" };
  let simples = false;
  for (const model of models) {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify(simples
          ? { model, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] }
          : { model, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }], thinking: { type: "disabled" }, output_config: { effort: "low" } }),
      });
      const raw = await r.text();
      let text = "";
      if (r.ok) { try { text = (JSON.parse(raw).content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join(""); } catch { /* segue */ } }
      last = { status: r.status, raw, model, text };
      if (r.ok) return last;
      if (r.status === 400 && !simples && /thinking|effort|output_config/i.test(raw)) { simples = true; tentativa--; continue; }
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
      const { data: c } = await admin.from("config").select("k,v").in("k", ["cron_secret", "claude_model"]);
      const cf = Object.fromEntries((c ?? []).map((r) => [r.k, r.v]));
      if (req.headers.get("x-diagnostico") !== cf.cron_secret) return json({ erro: "proibido" }, 403);
      const ck = Deno.env.get("ANTHROPIC_API_KEY");
      if (!ck) return json({ temChave: false });
      const db = await req.json().catch(() => ({}));
      const teste = String(db.prompt || "Responda só com a palavra ok.").slice(0, 15000);
      const docs = Array.isArray(db.arquivos) ? db.arquivos.slice(0, 2).map((a: { tipo: string; dados: string }) => a.tipo === "application/pdf" ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: a.dados } } : { type: "image", source: { type: "base64", media_type: a.tipo, data: a.dados } }) : [];
      const c2 = await claude(modelosClaude(cf.claude_model), ck, docs.length ? [...docs, { type: "text", text: teste }] : teste, db.prompt ? 1200 : 50);
      let uso = null;
      try { uso = JSON.parse(c2.raw).usage; } catch { /* segue */ }
      return json({ provedor: "claude", temChave: true, model: c2.model, status: c2.status, uso, resposta: (c2.text || c2.raw).slice(0, 1500) });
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
    if (!prompt || prompt.length > 15000) return json({ erro: "pedido_invalido" }, 400);
    // anexos (PDF e imagens) para o Claude ler: até 4 arquivos, cerca de 9 MB no total
    const anexos = Array.isArray(body.arquivos) ? body.arquivos.slice(0, 4) : [];
    let totalB64 = 0;
    // deno-lint-ignore no-explicit-any
    const blocos: any[] = [];
    for (const a of anexos) {
      const tipo = String(a?.tipo || ""), dados = String(a?.dados || "");
      if (!dados || !/^[A-Za-z0-9+/=]+$/.test(dados.slice(0, 200))) return json({ erro: "arquivo_invalido" }, 400);
      totalB64 += dados.length;
      if (tipo === "application/pdf") blocos.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: dados } });
      else if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(tipo)) blocos.push({ type: "image", source: { type: "base64", media_type: tipo, data: dados } });
      else return json({ erro: "arquivo_invalido" }, 400);
    }
    if (totalB64 > 12_500_000) return json({ erro: "arquivo_grande" }, 413);
    const conteudo = blocos.length ? [...blocos, { type: "text", text: prompt }] : prompt;
    const maxOut = Math.min(2000, Math.max(300, Number(body.max) || 800));

    const { data: cfgRows } = await admin.from("config").select("k,v").in("k", ["claude_model", "ia_limite_dia"]);
    const cfg = Object.fromEntries((cfgRows ?? []).map((r) => [r.k, r.v]));
    const limite = Number(cfg.ia_limite_dia || 80);

    const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const { data: uso } = await admin.from("ia_uso").select("n").eq("pessoa", m.pessoa).eq("dia", dia).maybeSingle();
    if ((uso?.n ?? 0) >= limite) return json({ erro: "limite_diario" }, 429);
    await admin.from("ia_uso").upsert({ pessoa: m.pessoa, dia, n: (uso?.n ?? 0) + 1 });

    const res = await claude(modelosClaude(cfg.claude_model), ckey, conteudo, maxOut);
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
