import { QUESTOES } from "./prova2026.js";
import {
  listarProfessores, nomeCurto, disciplinasDoProfessor, chave, carregarMapeamentos,
  salvarMapeamento, coberturaPorQuestao, DISCIPLINA_POR_CODIGO, escapar, htmlQuestao,
  lerCodigo, gravarCodigo
} from "./mapeamento.js";

const PROF_KEY = "mapeamento2027_professor";
const $ = (id) => document.getElementById(id);

const estado = {
  professor: "",
  disciplina: null,
  mapa: {},
  origem: "local",
  selecao: new Set(),
  notas: {},
  sujo: false,
  abertas: new Set()
};

function setStatus(html, tipo = "") {
  $("status").className = `status ${tipo}`;
  $("status").innerHTML = html;
}

function avisoOrigem() {
  if (estado.origem === "planilha") {
    return "As escolhas ficam salvas na planilha da coordenação e todos os professores enxergam a cobertura das questões.";
  }
  return "<strong>Atenção:</strong> a planilha ainda não recebeu a versão nova do Apps Script, então as escolhas ficam salvas <strong>apenas neste navegador</strong>. Veja as instruções no README.";
}

// ---------- seleção de professor / disciplina ----------

function montarProfessores() {
  const sel = $("profSelect");
  listarProfessores().forEach((nome) => {
    const o = document.createElement("option");
    o.value = nome;
    o.textContent = nomeCurto(nome);
    sel.appendChild(o);
  });
  const salvo = new URLSearchParams(location.search).get("prof") || localStorage.getItem(PROF_KEY);
  if (salvo && [...sel.options].some((o) => o.value === salvo)) sel.value = salvo;
}

function montarDisciplinas() {
  const sel = $("discSelect");
  sel.innerHTML = "";
  if (!estado.professor) {
    sel.disabled = true;
    return;
  }
  disciplinasDoProfessor(estado.professor).forEach((d) => {
    const o = document.createElement("option");
    o.value = d.codigo;
    const reg = estado.mapa[chave(estado.professor, d.codigo)];
    const qtd = reg ? ` — ${reg.questoes.length} questões` : "";
    o.textContent = `${d.codigo} · ${d.nome} (${d.turnos.join(" e ")})${qtd}`;
    sel.appendChild(o);
  });
  sel.disabled = false;
}

function carregarSelecaoDaDisciplina() {
  const reg = estado.mapa[chave(estado.professor, estado.disciplina.codigo)];
  estado.selecao = new Set((reg?.questoes || []).map(Number));
  estado.notas = { ...(reg?.notas || {}) };
  estado.sujo = false;
  estado.abertas = new Set();
}

function trocarProfessor() {
  if (estado.sujo && !confirm("Há alterações não salvas. Trocar mesmo assim?")) {
    $("profSelect").value = estado.professor;
    return;
  }
  estado.professor = $("profSelect").value;
  localStorage.setItem(PROF_KEY, estado.professor);
  montarDisciplinas();
  if (!estado.professor) {
    $("areaTrabalho").classList.add("hidden");
    return;
  }
  trocarDisciplina(true);
}

function trocarDisciplina(forcar = false) {
  if (!forcar && estado.sujo && !confirm("Há alterações não salvas nesta disciplina. Trocar mesmo assim?")) {
    $("discSelect").value = estado.disciplina.codigo;
    return;
  }
  const d = disciplinasDoProfessor(estado.professor).find((x) => x.codigo === $("discSelect").value);
  estado.disciplina = d;
  carregarSelecaoDaDisciplina();
  $("relatorioLink").href = `relatorio.html?prof=${encodeURIComponent(estado.professor)}`;
  $("areaTrabalho").classList.remove("hidden");
  render();
}

// ---------- lista de questões ----------

function questoesFiltradas() {
  const filtro = $("filtroSel").value;
  const secao = $("secaoSel").value;
  const termo = $("busca").value.trim().toLowerCase();
  const cob = coberturaPorQuestao(estado.mapa);
  return QUESTOES.filter((q) => {
    if (secao === "fg" && q.n > 30) return false;
    if (secao === "ce" && q.n <= 30) return false;
    if (filtro === "sugeridas" && !q.sugestoes.includes(estado.disciplina.codigo)) return false;
    if (filtro === "selecionadas" && !estado.selecao.has(q.n)) return false;
    if (filtro === "outros" && !cob[q.n].some((c) => !(c.professor === estado.professor && c.codigo === estado.disciplina.codigo))) return false;
    if (filtro === "semDono" && (cob[q.n].length > 0 || estado.selecao.has(q.n))) return false;
    if (termo) {
      const texto = `${q.tema} ${q.contexto} ${q.enunciado} ${Object.values(q.alternativas).join(" ")}`.toLowerCase();
      if (!texto.includes(termo)) return false;
    }
    return true;
  });
}

function chipsOutros(q, cob) {
  const outros = cob[q.n].filter(
    (c) => !(c.professor === estado.professor && c.codigo === estado.disciplina.codigo)
  );
  if (!outros.length) return "";
  return `<div class="chips"><span class="chipsRotulo">Também trabalhada por:</span>${outros
    .map((c) => {
      const d = DISCIPLINA_POR_CODIGO[c.codigo];
      return `<span class="chip" title="${escapar(d ? d.nome : c.codigo)}">${escapar(nomeCurto(c.professor))} · ${escapar(c.codigo)}</span>`;
    })
    .join("")}</div>`;
}

function render() {
  const cob = coberturaPorQuestao(estado.mapa);
  const lista = questoesFiltradas();
  const cod = estado.disciplina.codigo;

  $("lista").innerHTML = lista.length
    ? lista
        .map((q) => {
          const marcada = estado.selecao.has(q.n);
          const sugerida = q.sugestoes.includes(cod);
          const aberta = estado.abertas.has(q.n);
          return `
      <article class="qcard${marcada ? " marcada" : ""}" data-n="${q.n}">
        <div class="qtopo">
          <label class="check">
            <input type="checkbox" data-acao="marcar" ${marcada ? "checked" : ""} />
            <span class="qnum">Q${String(q.n).padStart(2, "0")}</span>
          </label>
          <div class="qinfo">
            <div class="qtema">${escapar(q.tema)}</div>
            <div class="qmeta">
              <span class="badge ${q.n <= 30 ? "fg" : "ce"}">${q.n <= 30 ? "Formação Geral" : "Específico"}</span>
              <span class="badge gab">Gabarito: ${q.gabarito}</span>
              ${sugerida ? '<span class="badge sug">sugerida p/ esta disciplina</span>' : ""}
              <span class="muted pequeno">pág. ${q.pagina}</span>
            </div>
            ${chipsOutros(q, cob)}
          </div>
          <div class="qacoes">
            <button class="secondary btnMini" data-acao="abrir">${aberta ? "Ocultar" : "Ver questão"}</button>
            <button class="secondary btnMini" data-acao="imagem">Página da prova</button>
          </div>
        </div>
        ${aberta ? `<div class="qcorpo">${htmlQuestao(q)}</div>` : ""}
        ${
          marcada
            ? `<div class="qnota"><label>Como vou trabalhar esta questão em 2027 (opcional)</label>
               <textarea data-acao="nota" rows="2" placeholder="ex.: retomar psicogênese na unidade 2; usar como avaliação diagnóstica">${escapar(estado.notas[q.n] || "")}</textarea></div>`
            : ""
        }
      </article>`;
        })
        .join("")
    : '<p class="muted painel">Nenhuma questão com esses filtros.</p>';

  renderContadores();
}

function renderContadores() {
  const cod = estado.disciplina.codigo;
  const sugeridas = QUESTOES.filter((q) => q.sugestoes.includes(cod)).length;
  const fg = [...estado.selecao].filter((n) => n <= 30).length;
  $("contadores").innerHTML = `
    <strong>${estado.selecao.size}</strong> questões escolhidas
    <span class="muted">(${fg} de Formação Geral · ${estado.selecao.size - fg} do Específico)</span>
    · <span class="muted">${sugeridas} sugeridas para ${escapar(cod)}</span>
    ${estado.sujo ? '<span class="naoSalvo">alterações não salvas</span>' : ""}`;
  $("salvarBtn").disabled = !estado.sujo;
}

function marcarSujo() {
  estado.sujo = true;
  renderContadores();
}

// ---------- eventos ----------

$("lista").addEventListener("change", (e) => {
  const card = e.target.closest(".qcard");
  if (!card || e.target.dataset.acao !== "marcar") return;
  const n = Number(card.dataset.n);
  if (e.target.checked) estado.selecao.add(n);
  else estado.selecao.delete(n);
  marcarSujo();
  render();
});

$("lista").addEventListener("input", (e) => {
  if (e.target.dataset.acao !== "nota") return;
  const n = Number(e.target.closest(".qcard").dataset.n);
  estado.notas[n] = e.target.value;
  marcarSujo();
});

$("lista").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-acao]");
  if (!btn) return;
  const n = Number(btn.closest(".qcard").dataset.n);
  const q = QUESTOES.find((x) => x.n === n);
  if (btn.dataset.acao === "abrir") {
    if (estado.abertas.has(n)) estado.abertas.delete(n);
    else estado.abertas.add(n);
    render();
  }
  if (btn.dataset.acao === "imagem") abrirImagem(q);
});

function abrirImagem(q) {
  $("imgTitulo").textContent = `Questão ${q.n} — página ${q.pagina} da prova (gabarito: ${q.gabarito})`;
  const imgs = [q.imagem_contexto, q.imagem].filter(Boolean);
  $("imgConteudo").innerHTML = imgs
    .map((src) => `<img src="${src}" alt="Página da prova" loading="lazy" />`)
    .join("");
  $("imgDialog").showModal();
}
$("fecharImg").addEventListener("click", () => $("imgDialog").close());
$("imgDialog").addEventListener("click", (e) => {
  if (e.target === $("imgDialog")) $("imgDialog").close();
});

$("profSelect").addEventListener("change", trocarProfessor);
$("discSelect").addEventListener("change", () => trocarDisciplina());
["filtroSel", "secaoSel"].forEach((id) => $(id).addEventListener("change", render));
$("busca").addEventListener("input", render);

$("sugeridasBtn").addEventListener("click", () => {
  QUESTOES.filter((q) => q.sugestoes.includes(estado.disciplina.codigo)).forEach((q) => estado.selecao.add(q.n));
  marcarSujo();
  render();
});

$("limparBtn").addEventListener("click", () => {
  if (!estado.selecao.size || !confirm("Desmarcar todas as questões desta disciplina?")) return;
  estado.selecao.clear();
  marcarSujo();
  render();
});

$("codigoInput").addEventListener("change", (e) => gravarCodigo(e.target.value));

$("salvarBtn").addEventListener("click", async () => {
  const btn = $("salvarBtn");
  btn.disabled = true;
  btn.textContent = "Salvando...";
  try {
    const { registro, origem } = await salvarMapeamento({
      professor: estado.professor,
      disciplina_codigo: estado.disciplina.codigo,
      disciplina_nome: estado.disciplina.nome,
      questoes: [...estado.selecao],
      notas: estado.notas
    });
    estado.mapa[chave(estado.professor, estado.disciplina.codigo)] = registro;
    estado.sujo = false;
    montarDisciplinas();
    $("discSelect").value = estado.disciplina.codigo;
    setStatus(
      origem === "planilha"
        ? `Salvo na planilha às ${new Date().toLocaleTimeString("pt-BR")}. ${avisoOrigem()}`
        : `Salvo neste navegador às ${new Date().toLocaleTimeString("pt-BR")}. ${avisoOrigem()}`,
      origem === "planilha" ? "ok" : "aviso"
    );
    render();
  } catch (err) {
    if (/código/i.test(err.message)) $("codigoBox").classList.remove("hidden");
    setStatus(`Não foi possível salvar na planilha: ${escapar(err.message)}. Uma cópia ficou neste navegador.`, "erro");
  } finally {
    btn.textContent = "Salvar";
    renderContadores();
  }
});

window.addEventListener("beforeunload", (e) => {
  if (estado.sujo) {
    e.preventDefault();
    e.returnValue = "";
  }
});

// ---------- início ----------

async function iniciar() {
  montarProfessores();
  $("codigoInput").value = lerCodigo();
  if (lerCodigo()) $("codigoBox").classList.remove("hidden");
  setStatus("Carregando escolhas já salvas...");
  try {
    const { mapa, origem } = await carregarMapeamentos();
    estado.mapa = mapa;
    estado.origem = origem;
    setStatus(avisoOrigem(), origem === "planilha" ? "" : "aviso");
  } catch (err) {
    setStatus(`Não consegui ler a planilha (${escapar(err.message)}). Mostrando o que está salvo neste navegador.`, "erro");
  }
  if ($("profSelect").value) trocarProfessor();
}

iniciar();
