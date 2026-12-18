import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const TZ = "America/Sao_Paulo";

let cfg: Record<string, string> | null = null;
async function config() {
  if (cfg) return cfg;
  const { data, error } = await admin.from("config").select("k,v");
  if (error) throw error;
  cfg = Object.fromEntries((data ?? []).map((r) => [r.k, r.v]));
  webpush.setVapidDetails(cfg.vapid_subject, cfg.vapid_public, cfg.vapid_private);
  return cfg;
}
async function nomes() {
  const { data } = await admin.from("membros").select("pessoa,nome");
  const n: Record<string, string> = { ivan: "Ivan", joyce: "Joyce", claude: "Claude", ia: "Claude" };
  for (const r of data ?? []) n[r.pessoa] = r.nome;
  return n;
}
function hojeSP(add = 0) {
  const d = new Date(Date.now() + add * 864e5);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}
function minutosSP() {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const [h, m] = p.split(":").map(Number);
  return h * 60 + m;
}
function quando(d: string, h: string) {
  if (!d) return "sem data";
  const dia = d === hojeSP() ? "hoje" : d === hojeSP(1) ? "amanhã" : d.slice(8, 10) + "/" + d.slice(5, 7);
  return dia + (h ? " às " + h : "");
}
// envia e conta quantos aparelhos receberam; "subs" diz quantos aparelhos deveriam receber
async function enviarDetalhe(pessoas: string[], payload: Record<string, unknown>) {
  await config();
  const { data: subs, error } = await admin.from("push_subs").select("endpoint,sub").in("pessoa", pessoas);
  if (error) { console.error("push_subs", error.message); return { ok: 0, subs: 1 }; }
  let ok = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification(s.sub, JSON.stringify(payload), { TTL: 6 * 3600, urgency: "high" });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from("push_subs").delete().eq("endpoint", s.endpoint);
      else console.error("push falhou", code, String(e));
    }
  }));
  return { ok, subs: (subs ?? []).length };
}
async function enviar(pessoas: string[], payload: Record<string, unknown>) {
  return (await enviarDetalhe(pessoas, payload)).ok;
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dm = (d: string) => d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "";

async function evento(req: Request, body: { tipo?: string; ids?: string[]; de?: string; acao?: string }) {
  let eu = "";
  if (body.acao === "interno") {
    const c = await config();
    if (req.headers.get("x-cron-secret") !== c.cron_secret || !["ivan", "joyce"].includes(String(body.de))) return json({ erro: "proibido" }, 403);
    eu = String(body.de);
  } else {
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const { data: u } = await admin.auth.getUser(jwt);
    const email = u?.user?.email?.toLowerCase();
    if (!email) return json({ erro: "sem login" }, 401);
    const { data: m } = await admin.from("membros").select("pessoa").ilike("email", email).maybeSingle();
    if (!m) return json({ erro: "sem acesso" }, 403);
    eu = m.pessoa as string;
  }
  const outro = eu === "ivan" ? "joyce" : "ivan";
  const n = await nomes();
  const ids = (body.ids ?? []).slice(0, 50).map(String);
  if (body.tipo !== "teste" && !ids.length) return json({ ok: 0 });

  if (body.tipo === "mensagem") {
    const { data: rows } = await admin.from("mensagens").select("*").in("id", ids);
    let ok = 0;
    for (const r of rows ?? []) {
      const alvo = (r.a === "claude" || r.a === "ia") ? (r.by === "ivan" ? ["joyce"] : r.by === "joyce" ? ["ivan"] : []) : [r.a === "ivan" ? "joyce" : "ivan"];
      ok += await enviar(alvo, { title: n[r.a] ?? "Mensagem", body: String(r.t).slice(0, 180), url: "./#chat", tag: "msg-" + r.id });
    }
    return json({ ok });
  }
  if (body.tipo === "tarefa") {
    const { data: rows } = await admin.from("tarefas").select("*").in("id", ids);
    const minhas = (rows ?? []).filter((r) => !r.done && (r.p === outro || r.p === "ambos"));
    if (!minhas.length) return json({ ok: 0 });
    const ev = minhas.every((r) => r.k === "e");
    const title = minhas.length > 1 ? `${n[eu]} ${ev ? "marcou " + minhas.length + " compromissos" : "criou " + minhas.length + " tarefas"}` : `${n[eu]} ${ev ? "marcou um compromisso" : "criou uma tarefa"}`;
    const bodyTxt = minhas.slice(0, 4).map((r) => `${r.t} (${quando(r.d, r.h)})`).join(", ");
    return json({ ok: await enviar([outro], { title, body: bodyTxt, url: ev ? "./#agenda" : "./#tarefas", tag: "tarefa-" + ids[0] }) });
  }
  if (body.tipo === "compra") {
    const { data: rows } = await admin.from("compras").select("t").in("id", ids);
    if (!rows?.length) return json({ ok: 0 });
    const itens = rows.map((r) => r.t);
    const bodyTxt = itens.slice(0, 5).join(", ") + (itens.length > 5 ? ` e mais ${itens.length - 5}` : "");
    return json({ ok: await enviar([outro], { title: `${n[eu]} adicionou na lista de compras`, body: bodyTxt, url: "./#compras", tag: "compras" }) });
  }
  if (body.tipo === "conta") {
    const { data: rows } = await admin.from("contas").select("t,valor,venc").in("id", ids).eq("pago", false);
    if (!rows?.length) return json({ ok: 0 });
    const txt = rows.slice(0, 3).map((r) => `${r.t} ${brl.format(Number(r.valor) || 0)}, vence ${dm(r.venc)}`).join("; ");
    return json({ ok: await enviar([outro], { title: rows.length > 1 ? `${n[eu]} adicionou ${rows.length} contas` : `${n[eu]} adicionou uma conta`, body: txt, url: "./#contas", tag: "conta-" + ids[0] }) });
  }
  if (body.tipo === "aviso") {
    const { data: rows } = await admin.from("avisos").select("t").in("id", ids);
    if (!rows?.length) return json({ ok: 0 });
    return json({ ok: await enviar([outro], { title: `${n[eu]} deixou um aviso`, body: String(rows[0].t).slice(0, 180), url: "./#hoje", tag: "aviso-" + ids[0] }) });
  }
  if (body.tipo === "teste") {
    return json({ ok: await enviar([eu], { title: "Casa Barros", body: "As notificações estão funcionando neste aparelho.", url: "./#hoje", tag: "teste" }) });
  }
  return json({ erro: "tipo desconhecido" }, 400);
}

async function marcar(chave: string) {
  const { data, error } = await admin.from("notificados").upsert({ chave }, { onConflict: "chave", ignoreDuplicates: true }).select("chave");
  if (error) console.error("marcar", chave, error.message);
  return (data ?? []).length > 0;
}
// lembrete já marcado: envia e, se nenhum aparelho recebeu havendo inscrição, apaga a marca
// para o cron do minuto seguinte tentar de novo (dentro da janela de 10 minutos de cada aviso)
async function enviarMarcado(chave: string, pessoas: string[], payload: Record<string, unknown>) {
  const r = await enviarDetalhe(pessoas, payload);
  if (r.subs > 0 && r.ok === 0) {
    const { error } = await admin.from("notificados").delete().eq("chave", chave);
    if (error) console.error("desmarcar", chave, error.message);
    else console.error("lembrete não entregue, nova tentativa no próximo minuto", chave);
  }
  return r.ok;
}

async function lembretes() {
  const n = await nomes();
  const hoje = hojeSP(), agora = minutosSP();
  // compromissos com horário: avisos escolhidos em cada um (padrão 30 min antes e na hora)
  const amanha = hojeSP(1);
  const { data: rows } = await admin.from("tarefas").select("*").eq("done", false).in("d", [hoje, amanha]).neq("h", "");
  let ok = 0;
  for (const r of rows ?? []) {
    const [hh, mm] = String(r.h).split(":").map(Number);
    const at = (r.d === amanha ? 1440 : 0) + hh * 60 + mm;
    const avs: number[] = !r.av ? [30, 0] : r.av === "-" ? [] : String(r.av).split(",").map(Number).filter((x: number) => x >= 0 && x <= 1440);
    const alvo = r.p === "ambos" ? ["ivan", "joyce"] : [r.p];
    const para = r.p === "ambos" ? "para os dois" : "para " + n[r.p];
    const faixa = r.hf ? `Das ${r.h} às ${r.hf}` : `Às ${r.h}`;
    for (const off of avs) {
      const quando = at - off;
      const chave = `${r.id}|${r.d}|${r.h}|av${off}`;
      if (agora >= quando && agora < quando + 10 && await marcar(chave)) {
        const title = off === 0 ? "Agora: " + r.t : off === 1440 ? `Amanhã às ${r.h}: ${r.t}` : off >= 60 ? `Em ${off / 60} ${off === 60 ? "hora" : "horas"}: ${r.t}` : `Em ${off} min: ${r.t}`;
        ok += await enviarMarcado(chave, alvo, { title, body: `${faixa}, ${para}.`, url: r.k === "e" ? "./#agenda" : "./#hoje", tag: "lembrete-" + r.id + "-" + off });
      }
    }
  }
  // contas: aviso 2 dias antes e no dia, às 9h
  if (agora >= 9 * 60 && agora < 9 * 60 + 10) {
    const em2 = hojeSP(2);
    const { data: cs } = await admin.from("contas").select("id,t,valor,venc,p").eq("pago", false).in("venc", [hoje, em2]);
    for (const c of cs ?? []) {
      const chave = `conta|${c.id}|${c.venc}|${c.venc === hoje ? "hoje" : "antes"}`;
      if (!(await marcar(chave))) continue;
      const alvo = c.p === "ambos" ? ["ivan", "joyce"] : [c.p];
      ok += await enviarMarcado(chave, alvo, { title: c.venc === hoje ? `Vence hoje: ${c.t}` : `Vence em 2 dias: ${c.t}`, body: `${brl.format(Number(c.valor) || 0)}, vencimento ${dm(c.venc)}.`, url: "./#contas", tag: "conta-" + c.id });
    }
  }
  if (agora >= 7 * 60 && agora < 7 * 60 + 10) {
    const { data: dia } = await admin.from("tarefas").select("t,h,hf,p").eq("done", false).eq("d", hoje);
    // tarefas atrasadas (não entram compromissos só de agenda)
    const { data: atr } = await admin.from("tarefas").select("t,d,p,k").eq("done", false).neq("d", "").lt("d", hoje).neq("k", "e");
    for (const pessoa of ["ivan", "joyce"]) {
      const minha = (r: { p: string }) => r.p === pessoa || r.p === "ambos";
      const l = (dia ?? []).filter(minha).sort((a, b) => (a.h || "99").localeCompare(b.h || "99"));
      const at = (atr ?? []).filter(minha).sort((a, b) => a.d.localeCompare(b.d));
      const chave = `resumo|${hoje}|${pessoa}`;
      if ((!l.length && !at.length) || !(await marcar(chave))) continue;
      const partes: string[] = [];
      if (l.length) partes.push("Hoje: " + l.slice(0, 4).map((r) => r.t + (r.h ? (r.hf ? ` das ${r.h} às ${r.hf}` : " às " + r.h) : "")).join(", ") + (l.length > 4 ? ` e mais ${l.length - 4}` : "") + ".");
      if (at.length) partes.push(`${at.length > 1 ? at.length + " tarefas atrasadas" : "1 tarefa atrasada"}: ` + at.slice(0, 3).map((r) => r.t).join(", ") + (at.length > 3 ? ` e mais ${at.length - 3}` : "") + ".");
      ok += await enviarMarcado(chave, [pessoa], { title: `Bom dia, ${n[pessoa]}!`, body: partes.join(" "), url: "./#hoje", tag: "resumo" });
    }
  }
  // limpeza das marcas antigas uma vez por dia (madrugada), e não a cada minuto
  if (agora >= 4 * 60 + 20 && agora < 4 * 60 + 30) {
    const { error } = await admin.from("notificados").delete().lt("em", new Date(Date.now() - 3 * 864e5).toISOString());
    if (error) console.error("limpeza notificados", error.message);
  }
  return json({ ok });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    if (body.acao === "lembretes") {
      const c = await config();
      if (req.headers.get("x-cron-secret") !== c.cron_secret) return json({ erro: "proibido" }, 403);
      return await lembretes();
    }
    return await evento(req, body);
  } catch (e) {
    console.error(e);
    return json({ erro: "interno" }, 500);
  }
});
