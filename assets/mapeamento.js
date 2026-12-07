// Leitura e gravação do mapeamento "questões x disciplinas" dos professores.
// Usa a mesma planilha/Apps Script do simulado (config.js). Enquanto a versão
// nova do Code.gs não estiver implantada, tudo fica salvo só neste navegador.

import { DISCIPLINAS, QUESTOES } from "./prova2026.js";

const LOCAL_KEY = "mapeamento2027_v1";
const CODE_KEY = "mapeamento2027_codigo";

export const QUESTAO_POR_NUMERO = Object.fromEntries(QUESTOES.map((q) => [q.n, q]));
export const DISCIPLINA_POR_CODIGO = Object.fromEntries(DISCIPLINAS.map((d) => [d.codigo, d]));

export function listarProfessores() {
  const nomes = new Set();
  DISCIPLINAS.forEach((d) => d.professores.forEach((p) => nomes.add(p.nome)));
  return [...nomes].sort((a, b) => nomeCurto(a).localeCompare(nomeCurto(b), "pt-BR"));
}

export function nomeCurto(nome) {
  return nome.replace(/^(Profa?\.\s*)?(Dra?\.|Ma\.|Me\.?|Mestre)?\s*/i, "").trim();
}

export function disciplinasDoProfessor(nome) {
  return DISCIPLINAS.filter((d) => d.professores.some((p) => p.nome === nome)).map((d) => ({
    ...d,
    turnos: d.professores.filter((p) => p.nome === nome).map((p) => p.turno)
  }));
}

export function chave(professor, codigo) {
  return `${professor}|${codigo}`;
}

// ---------- armazenamento local ----------

export function lerLocal() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY)) || {};
  } catch {
    return {};
  }
}

function gravarLocal(mapa) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(mapa));
}

export function lerCodigo() {
  return localStorage.getItem(CODE_KEY) || "";
}

export function gravarCodigo(c) {
  localStorage.setItem(CODE_KEY, c || "");
}

// ---------- planilha ----------

function urlPlanilha() {
  const url = window.SHEETS_WEBAPP_URL;
  if (!url || url.includes("COLE_AQUI")) return null;
  return url;
}

let suportePromise = null;

// Confere (via GET) se o Apps Script implantado já tem o mapeamento.
// Scripts antigos não têm doGet e devolvem HTML de erro: aí não enviamos POST,
// para não criar linhas vazias na aba de tentativas do simulado.
export function planilhaDisponivel() {
  if (!suportePromise) {
    const url = urlPlanilha();
    suportePromise = !url
      ? Promise.resolve(false)
      : fetch(`${url}?action=ping`)
          .then((r) => r.json())
          .then((j) => Boolean(j && j.ok && j.version >= 2))
          .catch(() => false);
  }
  return suportePromise;
}

// Devolve { mapa, origem } onde mapa = { "professor|codigo": registro }.
export async function carregarMapeamentos() {
  const local = lerLocal();
  if (!(await planilhaDisponivel())) {
    return { mapa: local, origem: "local" };
  }
  const res = await fetch(`${urlPlanilha()}?action=getMappings`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || "Erro ao ler a planilha.");
  const mapa = {};
  json.data.forEach((r) => {
    mapa[chave(r.professor, r.disciplina_codigo)] = r;
  });
  // Mantém no navegador o que ainda não chegou na planilha (ex.: salvo offline).
  Object.entries(local).forEach(([k, r]) => {
    if (r.pendente && (!mapa[k] || (r.atualizado_em || "") > (mapa[k].atualizado_em || ""))) {
      mapa[k] = r;
    }
  });
  gravarLocal(mapa);
  return { mapa, origem: "planilha" };
}

export async function salvarMapeamento(registro) {
  const reg = {
    ...registro,
    questoes: [...registro.questoes].map(Number).sort((a, b) => a - b),
    atualizado_em: new Date().toISOString()
  };
  const local = lerLocal();
  const k = chave(reg.professor, reg.disciplina_codigo);

  if (!(await planilhaDisponivel())) {
    local[k] = { ...reg, pendente: true };
    gravarLocal(local);
    return { registro: local[k], origem: "local" };
  }

  const res = await fetch(urlPlanilha(), {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "saveMapping", codigo: lerCodigo(), ...reg })
  });
  const json = await res.json();
  if (!json.ok) {
    local[k] = { ...reg, pendente: true };
    gravarLocal(local);
    throw new Error(json.error || "Erro ao salvar na planilha.");
  }
  local[k] = json.data;
  gravarLocal(local);
  return { registro: json.data, origem: "planilha" };
}

// Para cada questão, quem (professor + disciplina) já a selecionou.
export function coberturaPorQuestao(mapa) {
  const cob = {};
  QUESTOES.forEach((q) => (cob[q.n] = []));
  Object.values(mapa).forEach((r) => {
    (r.questoes || []).forEach((n) => {
      if (cob[n]) cob[n].push({ professor: r.professor, codigo: String(r.disciplina_codigo) });
    });
  });
  return cob;
}

export function escapar(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// HTML completo de uma questão (texto-base, enunciado, alternativas com gabarito).
export function htmlQuestao(q, { mostrarGabarito = true } = {}) {
  const alts = ["A", "B", "C", "D"]
    .map((l) => {
      const certa = mostrarGabarito && l === q.gabarito;
      return `<li class="alt${certa ? " certa" : ""}"><span class="letra">${l}</span><span>${escapar(q.alternativas[l])}</span>${certa ? '<span class="tagCerta">gabarito</span>' : ""}</li>`;
    })
    .join("");
  const ctx = q.contexto
    ? `<div class="contexto"><div class="rotulo">Texto-base (comum a outras questões)</div>${escapar(q.contexto)}</div>`
    : "";
  return `${ctx}<p class="enunciado">${escapar(q.enunciado)}</p><ol class="alts">${alts}</ol>
    <p class="muted pequeno">Figuras, gráficos e tirinhas aparecem só na página original: veja a imagem da página ${q.pagina}${q.contexto_pagina && q.contexto_pagina !== q.pagina ? ` (texto-base na página ${q.contexto_pagina})` : ""}.</p>`;
}
