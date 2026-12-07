import { QUESTOES, DISCIPLINAS, PROVA } from "./prova2026.js";
import {
  listarProfessores, nomeCurto, disciplinasDoProfessor, chave, carregarMapeamentos,
  coberturaPorQuestao, DISCIPLINA_POR_CODIGO, QUESTAO_POR_NUMERO, escapar, htmlQuestao
} from "./mapeamento.js";

const $ = (id) => document.getElementById(id);
let mapa = {};
let origem = "local";

function dataHoje() {
  return new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
}

function blocoQuestao(q, nota) {
  const completo = $("textoCompleto").checked;
  const imgs = $("comImagens").checked
    ? [q.imagem_contexto, q.imagem].filter(Boolean).map((s) => `<img class="paginaImg" src="${s}" alt="Página ${q.pagina} da prova" />`).join("")
    : "";
  return `
    <article class="qrel">
      <h4>Questão ${q.n} <span class="muted">· ${q.n <= 30 ? "Formação Geral Docente" : "Componente Específico"} · pág. ${q.pagina}</span>
        <span class="badge gab">Gabarito: ${q.gabarito}</span></h4>
      <div class="qtema">${escapar(q.tema)}</div>
      ${nota ? `<div class="notaProf"><strong>Como vou trabalhar:</strong> ${escapar(nota)}</div>` : ""}
      ${completo ? `<div class="qcorpo">${htmlQuestao(q)}</div>` : ""}
      ${imgs}
    </article>`;
}

function tabelaResumo(nums) {
  return `<table class="resumo"><thead><tr><th>Questão</th><th>Tema</th><th>Gabarito</th></tr></thead><tbody>
    ${nums.map((n) => {
      const q = QUESTAO_POR_NUMERO[n];
      return `<tr><td>Q${String(n).padStart(2, "0")}</td><td>${escapar(q.tema)}</td><td class="gabCel">${q.gabarito}</td></tr>`;
    }).join("")}</tbody></table>`;
}

function relatorioProfessor(prof) {
  const discs = disciplinasDoProfessor(prof);
  const partes = discs.map((d) => {
    const reg = mapa[chave(prof, d.codigo)];
    const nums = (reg?.questoes || []).map(Number).sort((a, b) => a - b);
    if (!nums.length) {
      return `<section class="painel discRel"><h3>${escapar(d.codigo)} · ${escapar(d.nome)}</h3>
        <p class="muted">Turno(s): ${d.turnos.join(" e ")} · Nenhuma questão escolhida ainda.
        <a class="printHide" href="professores.html?prof=${encodeURIComponent(prof)}">Escolher agora</a></p></section>`;
    }
    return `<section class="painel discRel">
      <h3>${escapar(d.codigo)} · ${escapar(d.nome)}</h3>
      <p class="muted">Turno(s): ${d.turnos.join(" e ")} · ${escapar(d.semestre)} · <strong>${nums.length} questões</strong>
        ${reg.atualizado_em ? ` · atualizado em ${new Date(reg.atualizado_em).toLocaleDateString("pt-BR")}` : ""}</p>
      ${tabelaResumo(nums)}
      ${nums.map((n) => blocoQuestao(QUESTAO_POR_NUMERO[n], reg.notas?.[n])).join("")}
    </section>`;
  });

  const total = new Set(discs.flatMap((d) => mapa[chave(prof, d.codigo)]?.questoes || [])).size;
  $("relatorio").innerHTML = `
    <section class="painel capa">
      <h2>Relatório de questões para 2027</h2>
      <p><strong>${escapar(prof)}</strong></p>
      <p>Base: ${escapar(PROVA.titulo)} · Caderno ${escapar(PROVA.caderno)} · gabarito oficial.</p>
      <p>${discs.length} disciplina(s) no 1º semestre de 2027 · <strong>${total}</strong> questões diferentes a trabalhar · gerado em ${dataHoje()}.</p>
    </section>
    ${partes.join("")}`;
}

function visaoGeral() {
  const cob = coberturaPorQuestao(mapa);
  const semDono = QUESTOES.filter((q) => !cob[q.n].length);

  const linhasDisc = DISCIPLINAS.map((d) => {
    const regs = Object.values(mapa).filter((r) => String(r.disciplina_codigo) === d.codigo && r.questoes?.length);
    const qs = new Set(regs.flatMap((r) => r.questoes));
    const profs = [...new Set(d.professores.map((p) => p.nome))];
    return `<tr><td>${d.codigo}</td><td>${escapar(d.nome)}</td>
      <td>${profs.map((p) => `<a href="?prof=${encodeURIComponent(p)}">${escapar(nomeCurto(p))}</a>`).join(", ")}</td>
      <td class="num">${qs.size || '<span class="muted">—</span>'}</td></tr>`;
  }).join("");

  const linhasQ = QUESTOES.map((q) => {
    const quem = cob[q.n];
    return `<tr class="${quem.length ? "" : "semDono"}"><td>Q${String(q.n).padStart(2, "0")}</td>
      <td>${escapar(q.tema)}</td><td class="gabCel">${q.gabarito}</td>
      <td class="num">${new Set(quem.map((c) => c.codigo)).size}</td>
      <td>${quem.length
        ? quem.map((c) => `<span class="chip" title="${escapar(DISCIPLINA_POR_CODIGO[c.codigo]?.nome || "")}">${escapar(nomeCurto(c.professor))} · ${c.codigo}</span>`).join(" ")
        : '<span class="alertaTxt">nenhuma disciplina</span>'}</td></tr>`;
  }).join("");

  const gab = QUESTOES.map((q) => `<div class="gabItem"><span>${q.n}</span><strong>${q.gabarito}</strong></div>`).join("");

  $("relatorio").innerHTML = `
    <section class="painel capa">
      <h2>Visão geral da coordenação</h2>
      <p>${escapar(PROVA.titulo)} · Caderno ${escapar(PROVA.caderno)} · gerado em ${dataHoje()}.</p>
      <div class="admin-grid kpisRel">
        <div class="kpi"><span>Questões cobertas</span><strong>${80 - semDono.length} de 80</strong></div>
        <div class="kpi"><span>Sem nenhuma disciplina</span><strong>${semDono.length}</strong></div>
        <div class="kpi"><span>Em 2 ou mais disciplinas</span><strong>${QUESTOES.filter((q) => new Set(cob[q.n].map((c) => c.codigo)).size >= 2).length}</strong></div>
        <div class="kpi"><span>Disciplinas com escolhas</span><strong>${new Set(Object.values(mapa).filter((r) => r.questoes?.length).map((r) => String(r.disciplina_codigo))).size} de ${DISCIPLINAS.length}</strong></div>
      </div>
      ${origem === "local" ? '<p class="status aviso">Mostrando apenas o que foi salvo <strong>neste navegador</strong> (a planilha ainda não tem a versão nova do Apps Script).</p>' : ""}
    </section>

    <section class="painel">
      <h3>Questões por disciplina</h3>
      <div class="tablewrap"><table><thead><tr><th>Código</th><th>Disciplina</th><th>Professores (clique para o relatório)</th><th>Questões</th></tr></thead>
      <tbody>${linhasDisc}</tbody></table></div>
    </section>

    <section class="painel">
      <h3>Cobertura das 80 questões</h3>
      <p class="muted">Uma questão pode ser trabalhada por várias disciplinas ao mesmo tempo. Linhas destacadas ainda não foram escolhidas por ninguém.</p>
      <div class="tablewrap"><table><thead><tr><th>Questão</th><th>Tema</th><th>Gabarito</th><th>Nº de disciplinas</th><th>Quem vai trabalhar</th></tr></thead>
      <tbody>${linhasQ}</tbody></table></div>
    </section>

    <section class="painel">
      <h3>Gabarito oficial — Tipo 01</h3>
      <div class="gabGrid">${gab}</div>
    </section>`;
}

function render() {
  const prof = $("profSelect").value;
  const url = new URL(location.href);
  if (prof) url.searchParams.set("prof", prof);
  else url.searchParams.delete("prof");
  history.replaceState(null, "", url);
  document.title = prof ? `Relatório 2027 — ${nomeCurto(prof)}` : "Relatório de questões 2027 — Pedagogia";
  if (prof) relatorioProfessor(prof);
  else visaoGeral();
}

async function iniciar() {
  const sel = $("profSelect");
  listarProfessores().forEach((nome) => {
    const o = document.createElement("option");
    o.value = nome;
    o.textContent = nomeCurto(nome);
    sel.appendChild(o);
  });
  const prof = new URLSearchParams(location.search).get("prof");
  if (prof && [...sel.options].some((o) => o.value === prof)) sel.value = prof;

  $("status").textContent = "Carregando...";
  try {
    ({ mapa, origem } = await carregarMapeamentos());
    $("status").textContent = "";
  } catch (err) {
    $("status").className = "status erro";
    $("status").textContent = `Não consegui ler a planilha (${err.message}). Mostrando o que está salvo neste navegador.`;
  }
  render();
}

$("profSelect").addEventListener("change", render);
$("textoCompleto").addEventListener("change", render);
$("comImagens").addEventListener("change", render);
$("imprimirBtn").addEventListener("click", () => window.print());
$("relatorio").addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="?prof="]');
  if (!a) return;
  e.preventDefault();
  $("profSelect").value = decodeURIComponent(a.getAttribute("href").slice(6));
  render();
  window.scrollTo(0, 0);
});

iniciar();
