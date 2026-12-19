import { validar } from "./validar.ts";
const base = { idempotency_key: "teste-0001", titulo: "Alinhamento na Dinamicar", data: "2026-12-22", hora_inicio: "11:00", responsavel: "ivan", categoria: "Compromissos", tipo: "e" };
const casos: [string, unknown, string | true][] = [
  ["compromisso válido", { ...base, notas: "Endereço", avisos_minutos: [60, 0] }, true],
  ["tarefa sem hora", { idempotency_key: "teste-0002", titulo: "Comprar presente", tipo: "t" }, true],
  ["data inexistente", { ...base, data: "2026-02-30" }, "data"],
  ["hora errada", { ...base, hora_inicio: "25:00" }, "hora_inicio"],
  ["hora 9:00 sem zero", { ...base, hora_inicio: "9:00" }, "hora_inicio"],
  ["fim antes do início", { ...base, hora_fim: "10:00" }, "hora_fim"],
  ["categoria desconhecida", { ...base, categoria: "Trabalho" }, "categoria"],
  ["responsável desconhecido", { ...base, responsavel: "maria" }, "responsavel"],
  ["campo extra", { ...base, id: "x" }, "id"],
  ["campo interno done", { ...base, done: true }, "done"],
  ["título vazio", { ...base, titulo: "  " }, "titulo"],
  ["título longo", { ...base, titulo: "x".repeat(141) }, "titulo"],
  ["título número", { ...base, titulo: 5 }, "titulo"],
  ["compromisso sem data", { ...base, data: "" }, "data"],
  ["aviso inválido", { ...base, avisos_minutos: [45] }, "avisos_minutos"],
  ["aviso sem hora", { idempotency_key: "teste-0003", titulo: "x", tipo: "e", data: "2026-12-22", avisos_minutos: [0] }, "avisos_minutos"],
  ["recorrência inválida", { ...base, recorrencia: "a" }, "recorrencia"],
  ["notas longas", { ...base, notas: "x".repeat(1001) }, "notas"],
  ["chave curta", { ...base, idempotency_key: "abc" }, "idempotency_key"],
  ["lista em vez de objeto", [base], "corpo"],
];
let f = 0;
for (const [nome, corpo, esperado] of casos) {
  const r = validar(corpo);
  const ok = esperado === true ? r.ok : (!r.ok && r.campo === esperado);
  if (!ok) { f++; console.log("FALHOU:", nome, JSON.stringify(r)); }
}
const v = validar({ ...base, avisos_minutos: [0, 30] }); console.log("avisos padrão ->", v.ok && JSON.stringify(v.linha.av));
const s = validar({ ...base, avisos_minutos: [] }); console.log("sem avisos ->", s.ok && s.linha.av);
console.log(`${casos.length - f}/${casos.length} casos ok`);
