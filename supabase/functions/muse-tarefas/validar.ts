// Validação da entrada do Muse: só os campos combinados, nos valores que o app aceita hoje.
export const CATS = ["Casa", "Contas", "Saúde", "Compromissos", "Mercado", "Lazer", "Outros"];
export const AVISOS = [0, 15, 30, 60, 120, 1440];
const CAMPOS = ["idempotency_key", "titulo", "data", "hora_inicio", "hora_fim", "responsavel", "categoria", "tipo", "notas", "recorrencia", "avisos_minutos"];
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

export type Linha = { t: string; d: string; h: string; hf: string; p: string; c: string; k: string; n: string; r: string; av: string };
export type Resultado = { ok: true; chave: string; linha: Linha } | { ok: false; campo: string; erro: string };

const falha = (campo: string, erro: string): Resultado => ({ ok: false, campo, erro });

function dataValida(s: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(s)) return false;
  const [a, m, d] = s.split("-").map(Number);
  const x = new Date(Date.UTC(a, m - 1, d));
  return x.getUTCFullYear() === a && x.getUTCMonth() === m - 1 && x.getUTCDate() === d && a >= 2020 && a <= 2100;
}
const texto = (v: unknown) => typeof v === "string";

export function validar(b: unknown): Resultado {
  if (!b || typeof b !== "object" || Array.isArray(b)) return falha("corpo", "o corpo precisa ser um objeto JSON");
  const o = b as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!CAMPOS.includes(k)) return falha(k, "campo desconhecido");

  const chave = o.idempotency_key;
  if (!texto(chave) || !/^[A-Za-z0-9._:-]{8,100}$/.test(chave as string)) return falha("idempotency_key", "obrigatória, de 8 a 100 caracteres (letras, números, . _ : -)");

  if (!texto(o.titulo)) return falha("titulo", "obrigatório, em texto");
  const t = (o.titulo as string).replace(/\s+/g, " ").trim();
  if (!t || t.length > 140) return falha("titulo", "de 1 a 140 caracteres");

  const tipo = o.tipo ?? "t";
  if (!texto(tipo) || !["t", "e", "te"].includes(tipo as string)) return falha("tipo", 'use "t" (tarefa), "e" (compromisso) ou "te" (compromisso que também aparece em Tarefas)');

  const d = o.data ?? "";
  if (!texto(d) || (d !== "" && !dataValida(d as string))) return falha("data", "use AAAA-MM-DD, com uma data que exista");
  if (tipo !== "t" && !d) return falha("data", "compromisso precisa de data");

  const h = o.hora_inicio ?? "", hf = o.hora_fim ?? "";
  if (!texto(h) || (h !== "" && !HM.test(h as string))) return falha("hora_inicio", "use HH:MM, de 00:00 a 23:59");
  if (!texto(hf) || (hf !== "" && !HM.test(hf as string))) return falha("hora_fim", "use HH:MM, de 00:00 a 23:59");
  if (hf && !h) return falha("hora_fim", "precisa de hora de início");
  if (hf && (hf as string) <= (h as string)) return falha("hora_fim", "precisa ser depois da hora de início");
  if (h && !d) return falha("hora_inicio", "hora precisa de data");

  const p = o.responsavel ?? "ambos";
  if (!texto(p) || !["ivan", "joyce", "ambos"].includes(p as string)) return falha("responsavel", 'use "ivan", "joyce" ou "ambos"');

  const c = o.categoria ?? "";
  if (!texto(c) || (c !== "" && !CATS.includes(c as string))) return falha("categoria", `use uma destas ou vazio: ${CATS.join(", ")}`);

  const n = o.notas ?? "";
  if (!texto(n) || (n as string).length > 1000) return falha("notas", "texto de até 1000 caracteres");

  const r = o.recorrencia ?? "";
  if (!texto(r) || !["", "d", "s", "m"].includes(r as string)) return falha("recorrencia", 'use vazio, "d" (todo dia), "s" (toda semana) ou "m" (todo mês)');
  if (r && !d) return falha("recorrencia", "repetição precisa de data");

  // avisos: ausente ou null = padrão do app (30 min antes e na hora); [] = sem aviso; lista = esses avisos
  let av = "";
  const a = o.avisos_minutos;
  if (a !== undefined && a !== null) {
    if (!Array.isArray(a) || a.length > AVISOS.length || a.some((x) => typeof x !== "number" || !AVISOS.includes(x)) || new Set(a).size !== a.length)
      return falha("avisos_minutos", `lista sem repetição com valores entre: ${AVISOS.join(", ")}`);
    if (a.length && !h) return falha("avisos_minutos", "avisos precisam de hora de início");
    av = a.length ? [...a].sort((x, y) => y - x).join(",") : "-";
    if (av === "30,0") av = "";
  }
  return { ok: true, chave: chave as string, linha: { t, d: d as string, h: h as string, hf: hf as string, p: p as string, c: c as string, k: tipo as string, n: (n as string).trim(), r: r as string, av } };
}
