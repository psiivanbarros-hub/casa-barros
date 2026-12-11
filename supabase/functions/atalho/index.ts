import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// Atalho da Siri: recebe um pedido falado e cria tarefas, compromissos, compras ou contas.
// Autenticação pelo token pessoal (tabela atalhos), passado em ?k=
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const TZ = "America/Sao_Paulo";
const txt = (t: string, s = 200) => new Response(t, { status: s, headers: { "Content-Type": "text/plain; charset=utf-8" } });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const ISO = /^\d{4}-\d\d-\d\d$/;
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dm = (d: string) => d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "";
const CATS = ["Casa", "Contas", "Saúde", "Compromissos", "Mercado", "Lazer", "Outros"];

function diaSP(add = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + add * 864e5));
}
function parseJson(t: string) {
  const s = t.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  try { return JSON.parse(a >= 0 && b > a ? s.slice(a, b + 1) : s); } catch { return null; }
}
const juntar = (l: string[]) => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l[l.length - 1];

async function lerTexto(req: Request) {
  const ct = req.headers.get("content-type") ?? "";
  const raw = await req.text().catch(() => "");
  if (ct.includes("json") || raw.trim().startsWith("{")) {
    try { const j = JSON.parse(raw); return String(j.texto ?? j.text ?? j.Texto ?? ""); } catch { /* segue */ }
  }
  if (ct.includes("form")) { const p = new URLSearchParams(raw); return p.get("texto") ?? p.get("text") ?? ""; }
  return raw;
}

async function claude(prompt: string) {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return null;
  const { data: cm } = await admin.from("config").select("v").eq("k", "claude_model").maybeSingle();
  const model = (cm?.v || "claude-haiku-5-5").split(",")[0].trim();
  for (const extra of [{ thinking: { type: "disabled" }, output_config: { effort: "low" } }, {}]) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: 500, messages: [{ role: "user", content: prompt }], ...extra }),
    });
    const raw = await r.text();
    if (r.ok) {
      try { return parseJson((JSON.parse(raw).content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("")); } catch { return null; }
    }
    if (!(r.status === 400 && /thinking|effort|output_config/i.test(raw))) { console.error("claude", r.status, raw.slice(0, 300)); return null; }
  }
  return null;
}

async function avisar(de: string, tipo: string, ids: string[]) {
  if (!ids.length) return;
  const { data: c } = await admin.from("config").select("v").eq("k", "cron_secret").maybeSingle();
  await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/push", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + Deno.env.get("SUPABASE_ANON_KEY"), "x-cron-secret": c?.v ?? "" },
    body: JSON.stringify({ acao: "interno", de, tipo, ids }),
  }).catch((e) => console.error("push", e));
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST" && req.method !== "GET") return txt("Use POST.", 405);
    const k0 = new URL(req.url).searchParams.get("k") ?? "";
    if (k0.length < 32) return txt("Endereço do atalho incompleto. Copie de novo no app.", 401);
    const { data: a } = await admin.from("atalhos").select("pessoa").eq("token", k0).maybeSingle();
    if (!a) return txt("Esse atalho não está mais valendo. Copie o endereço novo no app Casa Barros.", 401);
    const eu = a.pessoa as string;
    const pedido = (req.method === "POST" ? await lerTexto(req) : new URL(req.url).searchParams.get("texto") ?? "").trim().slice(0, 600);
    if (!pedido) return txt("Não ouvi nenhum pedido. Tente de novo.");

    const { data: cfg } = await admin.from("config").select("k,v").in("k", ["ia_limite_dia"]);
    const limite = Number(cfg?.[0]?.v || 80);
    const dia = diaSP();
    const { data: uso } = await admin.from("ia_uso").select("n").eq("pessoa", eu).eq("dia", dia).maybeSingle();
    const podeIA = (uso?.n ?? 0) < limite;

    const wd = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });
    const dias = [...Array(14)].map((_, i) => { const d = diaSP(i); return wd.format(new Date(d + "T12:00:00Z")).replace(".", "").slice(0, 3) + " " + d; }).join(", ");
    let acoes: Record<string, unknown>[] = [];
    let resposta = "";
    if (podeIA) {
      await admin.from("ia_uso").upsert({ pessoa: eu, dia, n: (uso?.n ?? 0) + 1 });
      const r = await claude(`Assistente do app de tarefas do casal Ivan (ivan) e Joyce (joyce). Pede: ${eu}; "eu/mim" = essa pessoa; sem ninguém citado = ambos.
Dias: ${dias}. Dia da semana sem detalhe = próxima ocorrência, hoje incluído.
Pedido falado à Siri: «${pedido}»
Responda apenas com o JSON, sem texto antes ou depois: {"resposta":"1 frase curta em português, para ser falada, sem travessões","acoes":[...]}
Ações: {"tipo":"criar_tarefa","t","k","d","h","p","c"} (k "e" compromisso de agenda com dia e hora marcados, como consulta, aula, reunião; k "t" afazer do dia a dia; d AAAA-MM-DD, h HH:MM, p ivan|joyce|ambos, c ${CATS.join("|")}; omita vazios) | {"tipo":"adicionar_compra","t"} (um item por ação, inicial maiúscula) | {"tipo":"criar_conta","t","valor":número,"venc":"AAAA-MM-DD","p","r":"m|a"}
Regras: itens de mercado vão para compras. Se não entender, acoes vazio e diga isso na resposta.`);
      if (r && Array.isArray(r.acoes)) { acoes = r.acoes.slice(0, 20); resposta = String(r.resposta ?? ""); }
    }
    if (!acoes.length && !resposta) {
      // sem IA: tudo vira item da lista de compras
      const itens = pedido.replace(/^(coloca|coloque|adiciona|adicione|bota|bote|põe|poe)\s+/i, "").replace(/\s+na lista( de compras)?\.?$/i, "")
        .split(/,|\se\s/i).map((x) => x.trim()).filter(Boolean).slice(0, 15);
      acoes = itens.map((t) => ({ tipo: "adicionar_compra", t: t.charAt(0).toUpperCase() + t.slice(1) }));
    }

    const now = Date.now();
    const novasT: string[] = [], novasC: string[] = [], novasK: string[] = [];
    const nomesC: string[] = [], nomesT: string[] = [], nomesK: string[] = [];
    for (const [i, x] of acoes.entries()) {
      const t = String(x.t ?? "").trim().slice(0, 140);
      if (!t) continue;
      if (x.tipo === "adicionar_compra") {
        const id = uid(); await admin.from("compras").insert({ id, t: t.slice(0, 80), done: false, ct: now + i, by: eu });
        novasC.push(id); nomesC.push(t);
      } else if (x.tipo === "criar_tarefa") {
        const id = uid(), p = ["ivan", "joyce", "ambos"].includes(String(x.p)) ? x.p : "ambos";
        const d = ISO.test(String(x.d)) ? String(x.d) : "", h = /^\d\d:\d\d$/.test(String(x.h)) ? String(x.h) : "";
        const k = ["t", "e", "te"].includes(String(x.k)) && !(String(x.k) !== "t" && !d) ? String(x.k) : "t";
        await admin.from("tarefas").insert({ id, t, k, d, h, p, c: CATS.includes(String(x.c)) ? x.c : "", r: "", n: "", done: false, done_at: 0, ct: now + i, by: eu });
        novasT.push(id); nomesT.push(t + (d ? " " + (d === dia ? "hoje" : d === diaSP(1) ? "amanhã" : "dia " + dm(d)) : "") + (h ? " às " + h : "") + (k === "t" ? " nas tarefas" : " na agenda"));
      } else if (x.tipo === "criar_conta") {
        const id = uid(), p = ["ivan", "joyce", "ambos"].includes(String(x.p)) ? x.p : "ambos";
        const valor = Math.max(0, Math.round((Number(x.valor) || 0) * 100) / 100), venc = ISO.test(String(x.venc)) ? String(x.venc) : dia;
        await admin.from("contas").insert({ id, t: t.slice(0, 80), valor, venc, r: ["m", "a"].includes(String(x.r)) ? x.r : "", p, n: "", pago: false, pago_em: 0, ct: now + i, by: eu });
        novasK.push(id); nomesK.push(`${t}, ${brl.format(valor)}, vence ${dm(venc)}`);
      }
    }
    await Promise.all([avisar(eu, "compra", novasC), avisar(eu, "tarefa", novasT), avisar(eu, "conta", novasK)]);

    if (!novasC.length && !novasT.length && !novasK.length) return txt(resposta || "Não entendi o pedido. Tente de novo com outras palavras.");
    const partes: string[] = [];
    if (nomesC.length) partes.push(`${juntar(nomesC)} na lista de compras`);
    if (nomesT.length) partes.push(juntar(nomesT));
    if (nomesK.length) partes.push(`conta: ${juntar(nomesK)}`);
    return txt("Pronto. " + partes.join("; ") + ".");
  } catch (e) {
    console.error(e);
    return txt("Deu um erro no Casa Barros. Tente de novo daqui a pouco.", 500);
  }
});
