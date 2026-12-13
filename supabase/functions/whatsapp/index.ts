import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// WhatsApp do Casa Barros (API oficial da Meta, número de teste).
// GET: verificação do webhook. POST: mensagens recebidas -> Claude -> app -> resposta no WhatsApp.
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const TZ = "America/Sao_Paulo";
const ISO = /^\d{4}-\d\d-\d\d$/, HM = /^\d\d:\d\d$/;
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dm = (d: string) => d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const CATS = ["Casa", "Contas", "Saúde", "Compromissos", "Mercado", "Lazer", "Outros"];
const juntar = (l: string[]) => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l[l.length - 1];
const diaSP = (add = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + add * 864e5));
const wdia = (d: string) => new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z")).replace(".", "").slice(0, 3);
const quando = (d: string, h: string, hf = "") => (d ? (d === diaSP() ? "hoje" : d === diaSP(1) ? "amanhã" : `${wdia(d)} ${dm(d)}`) : "sem data") + (h ? (hf ? ` das ${h} às ${hf}` : ` às ${h}`) : "");

async function cfg(keys: string[]) {
  const { data } = await admin.from("config").select("k,v").in("k", keys);
  return Object.fromEntries((data ?? []).map((r) => [r.k, r.v])) as Record<string, string>;
}

async function assinaturaOk(req: Request, raw: string) {
  const secret = Deno.env.get("META_APP_SECRET");
  if (!secret) return true;
  const sig = req.headers.get("x-hub-signature-256") ?? "";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = "sha256=" + [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (hex.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

async function enviar(phoneId: string, to: string, texto: string) {
  const token = Deno.env.get("WHATSAPP_TOKEN");
  if (!token) { console.error("sem WHATSAPP_TOKEN"); return; }
  const { graph } = await cfg(["graph"]).then((c) => ({ graph: c.graph || "v23.0" }));
  const manda = (num: string) => fetch(`https://graph.facebook.com/${graph}/${phoneId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ messaging_product: "whatsapp", to: num, type: "text", text: { body: texto.slice(0, 3900) } }),
  });
  let r = await manda(to);
  if (!r.ok) {
    const err = await r.text();
    // Brasil: o WhatsApp às vezes entrega o número sem o 9 da frente; a lista de teste costuma ter com o 9.
    if (/^55\d{10}$/.test(to)) {
      r = await manda(to.slice(0, 4) + "9" + to.slice(4));
      if (r.ok) return;
    }
    console.error("whatsapp envio", r.status, err.slice(0, 400));
  }
}

async function claude(prompt: string) {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return null;
  const { claude_model } = await cfg(["claude_model"]);
  const model = (claude_model || "claude-haiku-5-5").split(",")[0].trim();
  for (const extra of [{ thinking: { type: "disabled" }, output_config: { effort: "low" } }, {}]) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: 700, messages: [{ role: "user", content: prompt }], ...extra }),
    });
    const raw = await r.text();
    if (r.ok) {
      try {
        const t = (JSON.parse(raw).content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
        const a = t.indexOf("{"), b = t.lastIndexOf("}");
        return JSON.parse(a >= 0 && b > a ? t.slice(a, b + 1) : t);
      } catch { return null; }
    }
    if (!(r.status === 400 && /thinking|effort|output_config/i.test(raw))) { console.error("claude", r.status, raw.slice(0, 300)); return null; }
  }
  return null;
}

async function avisar(de: string, tipo: string, ids: string[]) {
  if (!ids.length) return;
  const { cron_secret } = await cfg(["cron_secret"]);
  await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/push", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + Deno.env.get("SUPABASE_ANON_KEY"), "x-cron-secret": cron_secret ?? "" },
    body: JSON.stringify({ acao: "interno", de, tipo, ids }),
  }).catch((e) => console.error("push", e));
}

async function pedido(eu: string, nomes: Record<string, string>, texto: string): Promise<string> {
  const hoje = diaSP();
  const { ia_limite_dia } = await cfg(["ia_limite_dia"]);
  const { data: uso } = await admin.from("ia_uso").select("n").eq("pessoa", eu).eq("dia", hoje).maybeSingle();
  if ((uso?.n ?? 0) >= Number(ia_limite_dia || 80)) return "Você chegou ao limite de pedidos ao Claude por hoje. Amanhã libera de novo.";
  await admin.from("ia_uso").upsert({ pessoa: eu, dia: hoje, n: (uso?.n ?? 0) + 1 });

  const fim = diaSP(21);
  const [{ data: ts }, { data: cs }, { data: ks }] = await Promise.all([
    admin.from("tarefas").select("id,t,k,d,h,hf,p,done").or(`d.eq."",and(d.gte.${diaSP(-7)},d.lte.${fim})`).eq("done", false).order("d").limit(60),
    admin.from("compras").select("id,t").eq("done", false).order("ct").limit(40),
    admin.from("contas").select("id,t,valor,venc,p").eq("pago", false).order("venc").limit(20),
  ]);
  const mapa: Record<string, string> = {};
  const lt = (ts ?? []).map((t, i) => { mapa["t" + (i + 1)] = t.id; return [`t${i + 1}`, t.t, t.k, t.p, t.d, t.h, t.hf].join("|").replace(/\|+$/, ""); }).join("\n") || "(nenhuma)";
  const lc = (cs ?? []).map((c) => c.t).join(", ") || "(vazia)";
  const lk = (ks ?? []).map((k) => `${k.t} ${brl.format(Number(k.valor) || 0)} vence ${k.venc} (${k.p})`).join("\n") || "(nenhuma)";
  const dias = [...Array(14)].map((_, i) => `${wdia(diaSP(i))} ${diaSP(i)}`).join(", ");
  const agora = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date());

  const r = await claude(`Assistente do app Casa Barros, do casal ${nomes.ivan} (ivan) e ${nomes.joyce} (joyce), falando pelo WhatsApp. Quem escreve: ${nomes[eu]} (${eu}); "eu/mim" = essa pessoa; sem ninguém citado = ambos.
Agora: ${hoje} ${agora}. Dias: ${dias}. Dia da semana sem detalhe = próxima ocorrência, hoje incluído.
Agenda e tarefas abertas (id|título|tipo e=agenda t=tarefa te=os dois|p|data|início|fim):
${lt}
Lista de compras: ${lc}
Contas a pagar:
${lk}
Mensagem: «${texto.slice(0, 800)}»
Responda apenas com o JSON: {"resposta":"resposta curta e simpática em português, sem travessões; se for pergunta, responda com os dados acima","acoes":[...]}
Ações: {"tipo":"criar_tarefa","t","k","d","h","hf","p","c"} (k "e" compromisso com dia e hora, como consulta, aula, reunião; k "t" afazer; d AAAA-MM-DD; h e hf HH:MM; p ivan|joyce|ambos; c ${CATS.join("|")}; omita vazios) | {"tipo":"concluir_tarefa","id"} | {"tipo":"adicionar_compra","t"} (um item por ação) | {"tipo":"criar_conta","t","valor":número,"venc":"AAAA-MM-DD","p","r":"m|a"}
Regras: faça só o que foi pedido. Pergunta ou conversa: acoes vazio. Faltou dado essencial: pergunte, acoes vazio.`);
  if (!r) return "Não consegui falar com o Claude agora. Tente de novo em instantes.";

  const acoes = Array.isArray(r.acoes) ? r.acoes.slice(0, 20) : [];
  const feitos: string[] = [];
  const novasT: string[] = [], novasC: string[] = [], novasK: string[] = [];
  const now = Date.now();
  for (const [i, x] of acoes.entries()) {
    const t = String(x.t ?? "").trim().slice(0, 140);
    if (x.tipo === "adicionar_compra" && t) {
      const id = uid(); await admin.from("compras").insert({ id, t: t.slice(0, 80), done: false, ct: now + i, by: eu });
      novasC.push(id); feitos.push(`Lista de compras: ${t}`);
    } else if (x.tipo === "criar_tarefa" && t) {
      const d = ISO.test(String(x.d)) ? String(x.d) : "", h = HM.test(String(x.h)) ? String(x.h) : "";
      const hf = h && HM.test(String(x.hf)) && String(x.hf) > h ? String(x.hf) : "";
      const k = ["t", "e", "te"].includes(String(x.k)) && !(String(x.k) !== "t" && !d) ? String(x.k) : "t";
      const p = ["ivan", "joyce", "ambos"].includes(String(x.p)) ? String(x.p) : "ambos";
      const id = uid();
      await admin.from("tarefas").insert({ id, t, k, d, h, hf, p, c: CATS.includes(String(x.c)) ? x.c : "", r: "", n: "", av: "", done: false, done_at: 0, ct: now + i, by: eu });
      novasT.push(id); feitos.push(`${k === "t" ? "Tarefa" : "Agenda"}: ${t} (${quando(d, h, hf)}, ${p === "ambos" ? "os dois" : nomes[p]})`);
    } else if (x.tipo === "concluir_tarefa" && mapa[String(x.id)]) {
      const { data: tt } = await admin.from("tarefas").update({ done: true, done_at: now, updated_at: new Date().toISOString() }).eq("id", mapa[String(x.id)]).select("t");
      if (tt?.[0]) feitos.push(`Concluída: ${tt[0].t}`);
    } else if (x.tipo === "criar_conta" && t) {
      const valor = Math.max(0, Math.round((Number(x.valor) || 0) * 100) / 100), venc = ISO.test(String(x.venc)) ? String(x.venc) : hoje;
      const p = ["ivan", "joyce", "ambos"].includes(String(x.p)) ? String(x.p) : "ambos";
      const id = uid();
      await admin.from("contas").insert({ id, t: t.slice(0, 80), valor, venc, r: ["m", "a"].includes(String(x.r)) ? x.r : "", p, n: "", pago: false, pago_em: 0, ct: now + i, by: eu });
      novasK.push(id); feitos.push(`Conta: ${t}, ${brl.format(valor)}, vence ${dm(venc)}`);
    }
  }
  await Promise.all([avisar(eu, "tarefa", novasT), avisar(eu, "compra", novasC), avisar(eu, "conta", novasK)]);
  const resp = String(r.resposta ?? "").trim();
  return feitos.length ? `${resp || "Pronto!"}\n\n${feitos.map((f) => "✓ " + f).join("\n")}` : (resp || "Não entendi. Pode escrever de outro jeito?");
}

async function processar(body: Record<string, unknown>) {
  const { data: ms } = await admin.from("membros").select("pessoa,nome,wa");
  const nomes: Record<string, string> = { ivan: "Ivan", joyce: "Joyce" };
  for (const m of ms ?? []) nomes[m.pessoa] = m.nome;
  // deno-lint-ignore no-explicit-any
  for (const e of (body.entry as any[]) ?? []) for (const ch of e.changes ?? []) {
    const v = ch.value ?? {};
    const phoneId = v.metadata?.phone_number_id;
    for (const st of v.statuses ?? []) {
      const err = st.errors?.[0];
      await admin.from("config").upsert({ k: "wa_ultimo_status", v: JSON.stringify({ em: new Date().toISOString(), status: st.status, para: st.recipient_id, erro: err ? `${err.code} ${err.title}` : "" }) });
    }
    for (const msg of v.messages ?? []) {
      const { data: novo } = await admin.from("notificados").upsert({ chave: "wa|" + msg.id }, { onConflict: "chave", ignoreDuplicates: true }).select("chave");
      if (!novo?.length) continue;
      const from = String(msg.from ?? "");
      const variantes = [from, /^55\d{10}$/.test(from) ? from.slice(0, 4) + "9" + from.slice(4) : "", /^55\d{11}$/.test(from) ? from.slice(0, 4) + from.slice(5) : ""].filter(Boolean);
      const membro = (ms ?? []).find((m) => m.wa && variantes.includes(m.wa));
      const texto = msg.type === "text" ? String(msg.text?.body ?? "") : "";
      const cod = texto.match(/^\s*(?:vincular\s*)?(\d{6})\s*$/i);
      if (cod) {
        const { data: c } = await admin.from("wa_codigos").select("pessoa,expira").eq("codigo", cod[1]).maybeSingle();
        if (c && new Date(c.expira) > new Date()) {
          await admin.from("membros").update({ wa: "" }).eq("wa", from);
          await admin.from("membros").update({ wa: from }).eq("pessoa", c.pessoa);
          await admin.from("wa_codigos").delete().eq("codigo", cod[1]);
          await enviar(phoneId, from, `Pronto, ${nomes[c.pessoa]}! Seu WhatsApp está ligado ao Casa Barros.\n\nÉ só me mandar o que precisa, por exemplo:\n• dentista da Joyce dia 18 às 15h\n• coloca leite e pão na lista\n• conta de luz 639 reais vence dia 15\n• o que temos amanhã?`);
        } else {
          await enviar(phoneId, from, "Esse código não vale mais. Gere um novo no app: menu da foto, WhatsApp.");
        }
        continue;
      }
      if (!membro) {
        await enviar(phoneId, from, "Olá! Para ligar este WhatsApp ao Casa Barros, abra o app, toque na sua foto, depois em WhatsApp, e mande aqui o código de 6 números que aparecer.");
        continue;
      }
      if (!texto.trim()) {
        await enviar(phoneId, from, msg.type === "audio" ? "Por enquanto eu só entendo mensagens escritas. Dica: use o microfone do teclado para ditar o texto." : "Por enquanto eu só entendo mensagens escritas.");
        continue;
      }
      const resposta = await pedido(membro.pessoa, nomes, texto);
      await enviar(phoneId, from, resposta);
    }
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const { wa_verify } = await cfg(["wa_verify"]);
    if (url.searchParams.get("hub.mode") === "subscribe" && wa_verify && url.searchParams.get("hub.verify_token") === wa_verify) {
      return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
    }
    return new Response("proibido", { status: 403 });
  }
  if (req.method !== "POST") return new Response("ok");
  const diag = req.headers.get("x-diagnostico");
  if (diag) {
    const { cron_secret, graph } = await cfg(["cron_secret", "graph"]);
    if (!cron_secret || diag !== cron_secret) return new Response("proibido", { status: 403 });
    const b = await req.json().catch(() => ({}));
    const token = Deno.env.get("WHATSAPP_TOKEN");
    if (!token) return Response.json({ erro: "sem WHATSAPP_TOKEN" });
    const r = await fetch(`https://graph.facebook.com/${graph || "v23.0"}/${b.phone_id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ messaging_product: "whatsapp", to: b.para, type: "template", template: { name: b.modelo || "hello_world", language: { code: "en_US" } } }),
    });
    return Response.json({ status: r.status, resposta: (await r.text()).slice(0, 800) });
  }
  const raw = await req.text();
  if (!(await assinaturaOk(req, raw))) return new Response("assinatura inválida", { status: 401 });
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(raw); } catch { return new Response("ok"); }
  const tarefa = processar(body).catch((e) => console.error("whatsapp", e));
  // responde rápido para a Meta e termina o trabalho em segundo plano
  // deno-lint-ignore no-explicit-any
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(tarefa); else await tarefa;
  return new Response("ok");
});
