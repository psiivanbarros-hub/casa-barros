import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { validar } from "./validar.ts";

// Entrada estreita do Muse: cria 1 tarefa ou compromisso por pedido, e nada mais.
// Autenticação: cabeçalho x-muse-chave, comparado com o hash guardado em config (muse_chave_hash).
// Desligar: config muse_ativo diferente de "1". Revogar: apagar ou trocar muse_chave_hash.
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const POR_MINUTO = 10, POR_DIA = 60, MAX_CORPO = 8000;

async function sha256(s: string) {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const norm = (s: string) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const saida = (t: Record<string, unknown>) => ({
  id: t.id, titulo: t.t, data: t.d, hora_inicio: t.h, hora_fim: t.hf, responsavel: t.p, categoria: t.c, tipo: t.k, recorrencia: t.r,
});

async function avisar(ids: string[]) {
  const { data: c } = await admin.from("config").select("v").eq("k", "cron_secret").maybeSingle();
  await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/push", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + Deno.env.get("SUPABASE_ANON_KEY"), "x-cron-secret": c?.v ?? "" },
    body: JSON.stringify({ acao: "interno", de: "ivan", tipo: "tarefa", ids }),
  }).catch(() => console.error("push falhou"));
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ erro: "use POST" }, 405);
    if (new URL(req.url).search) return json({ erro: "não envie nada na URL", campo: "url" }, 400);

    // autenticação (nunca registrar a chave)
    const chaveEnviada = req.headers.get("x-muse-chave") ?? "";
    const { data: cfg } = await admin.from("config").select("k,v").in("k", ["muse_chave_hash", "muse_ativo"]);
    const c = Object.fromEntries((cfg ?? []).map((x) => [x.k, x.v]));
    if (c.muse_ativo !== "1" || !c.muse_chave_hash || chaveEnviada.length < 32 || !iguais(await sha256(chaveEnviada), c.muse_chave_hash))
      return json({ erro: "não autorizado" }, 401);

    if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) return json({ erro: "envie JSON", campo: "corpo" }, 400);
    const raw = await req.text();
    if (raw.length > MAX_CORPO) return json({ erro: "corpo grande demais", campo: "corpo" }, 400);
    let corpo: unknown;
    try { corpo = JSON.parse(raw); } catch { return json({ erro: "JSON inválido", campo: "corpo" }, 400); }

    const v = validar(corpo);
    if (!v.ok) return json({ erro: v.erro, campo: v.campo }, 400);

    // repetição do mesmo pedido: devolve o item já criado
    const { data: ja } = await admin.from("muse_pedidos").select("tarefa_id").eq("chave", v.chave).maybeSingle();
    if (ja) {
      const { data: t } = await admin.from("tarefas").select("id,t,d,h,hf,p,c,k,r").eq("id", ja.tarefa_id).maybeSingle();
      return json({ repetido: true, item: t ? saida(t) : { id: ja.tarefa_id } }, 200);
    }

    // limite de uso
    const agora = Date.now();
    const [{ count: min }, { count: dia }] = await Promise.all([
      admin.from("muse_pedidos").select("chave", { count: "exact", head: true }).gte("criado", new Date(agora - 60_000).toISOString()),
      admin.from("muse_pedidos").select("chave", { count: "exact", head: true }).gte("criado", new Date(agora - 86_400_000).toISOString()),
    ]);
    if ((min ?? 0) >= POR_MINUTO || (dia ?? 0) >= POR_DIA) return json({ erro: "limite de pedidos atingido, tente mais tarde" }, 429);

    // duplicidade provável: mesmo título, dia, hora e responsável ainda em aberto
    const L = v.linha;
    const { data: mesmos } = await admin.from("tarefas").select("id,t,d,h,hf,p,c,k,r").eq("d", L.d).eq("h", L.h).eq("p", L.p).eq("done", false).limit(200);
    const dup = (mesmos ?? []).find((t) => norm(t.t) === norm(L.t));
    if (dup) return json({ erro: "já existe um item igual em aberto; o Ivan decide se cria outro", conflito: saida(dup) }, 409);

    // reserva a chave antes de gravar (a chave única impede duplicar em pedidos simultâneos)
    const id = uid();
    const { error: e1 } = await admin.from("muse_pedidos").insert({ chave: v.chave, tarefa_id: id });
    if (e1) {
      if (e1.code === "23505") return json({ erro: "pedido repetido em andamento, tente de novo em instantes" }, 409);
      console.error("muse_pedidos", e1.code);
      return json({ erro: "erro interno" }, 500);
    }
    const linha = { id, ...L, cor: "", done: false, done_at: 0, ct: agora, by: "ivan" };
    const { error: e2 } = await admin.from("tarefas").insert(linha);
    if (e2) {
      console.error("tarefas", e2.code);
      await admin.from("muse_pedidos").delete().eq("chave", v.chave);
      return json({ erro: "erro interno, nada foi gravado" }, 500);
    }
    // confere a gravação lendo de volta
    const { data: lida } = await admin.from("tarefas").select("id,t,d,h,hf,p,c,k,r").eq("id", id).maybeSingle();
    if (!lida) {
      await admin.from("muse_pedidos").delete().eq("chave", v.chave);
      return json({ erro: "erro interno, a gravação não foi confirmada" }, 500);
    }
    if (L.p !== "ivan") await avisar([id]);
    return json({ criado: true, item: saida(lida) }, 201);
  } catch {
    console.error("erro inesperado");
    return json({ erro: "erro interno" }, 500);
  }
});
