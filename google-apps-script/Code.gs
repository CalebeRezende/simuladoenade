// Cole este código no editor do Apps Script (Extensões > Apps Script) de uma
// planilha do Google Sheets. Depois publique como Web App (Implantar > Nova
// implantação > Tipo: Aplicativo da Web > Executar como: Eu > Quem tem
// acesso: Qualquer pessoa) e copie a URL para o config.js do site.

// Senha já definida. Troque aqui se quiser usar outra.
var ADMIN_PASSWORD = "iI6Rjh4WZz0AI93ud9NM";
var SHEET_NAME = "attempts";

// Mapeamento de questões por disciplina (site professores.html).
// Se quiser exigir um código para os professores salvarem, preencha abaixo.
// Deixe "" para não exigir código.
var PROF_PASSWORD = "";
var MAP_SHEET_NAME = "mapeamento_2027";
var MAP_HEADERS = [
  "chave", "professor", "disciplina_codigo", "disciplina_nome",
  "questoes", "notas", "atualizado_em"
];

var HEADERS = [
  "id", "created_at", "nome", "email", "prova_codigo", "prova_label",
  "gabarito_codigo", "gabarito_label", "respostas", "correcao",
  "acertos", "erros", "em_branco", "anuladas", "total_questoes",
  "nota_texto", "percentual", "iniciado_em", "enviado_em",
  "duracao_segundos", "user_agent"
];

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
  }
  return sheet;
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// GET: leitura pública do mapeamento (usado também como "ping" pelo site
// para saber se esta versão do script já foi implantada).
function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || "";
    if (action === "getMappings") {
      return jsonResponse_({ ok: true, version: 2, data: listMappings_() });
    }
    return jsonResponse_({ ok: true, version: 2 });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);

    if (body.action === "saveMapping") {
      if (PROF_PASSWORD && body.codigo !== PROF_PASSWORD) {
        return jsonResponse_({ ok: false, error: "Código dos professores incorreto." });
      }
      return jsonResponse_({ ok: true, data: saveMapping_(body) });
    }

    if (body.action === "getMappings") {
      return jsonResponse_({ ok: true, data: listMappings_() });
    }

    if (body.action === "list") {
      if (body.password !== ADMIN_PASSWORD) {
        return jsonResponse_({ ok: false, error: "Senha incorreta." });
      }
      return jsonResponse_({ ok: true, data: listAttempts_() });
    }

    if (body.action === "delete") {
      if (body.password !== ADMIN_PASSWORD) {
        return jsonResponse_({ ok: false, error: "Senha incorreta." });
      }
      var deleted = deleteAttempt_(body.id);
      if (!deleted) {
        return jsonResponse_({ ok: false, error: "Tentativa não encontrada." });
      }
      return jsonResponse_({ ok: true });
    }

    return jsonResponse_({ ok: true, id: insertAttempt_(body) });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function insertAttempt_(payload) {
  var sheet = getSheet_();
  var id = Utilities.getUuid();
  var row = [
    id,
    new Date().toISOString(),
    payload.nome || "",
    payload.email || "",
    payload.prova_codigo || "",
    payload.prova_label || "",
    payload.gabarito_codigo || "",
    payload.gabarito_label || "",
    JSON.stringify(payload.respostas || {}),
    JSON.stringify(payload.correcao || []),
    payload.acertos || 0,
    payload.erros || 0,
    payload.em_branco || 0,
    payload.anuladas || 0,
    payload.total_questoes || 80,
    payload.nota_texto || "",
    payload.percentual || 0,
    payload.iniciado_em || "",
    payload.enviado_em || "",
    payload.duracao_segundos || 0,
    payload.user_agent || ""
  ];
  sheet.appendRow(row);
  return id;
}

function deleteAttempt_(id) {
  var sheet = getSheet_();
  var values = sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (values[i][0] === id) {
      sheet.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}

function listAttempts_() {
  var sheet = getSheet_();
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];

  var headers = values[0];
  var rows = values.slice(1).map(function (row) {
    var obj = {};
    headers.forEach(function (h, i) { obj[h] = row[i]; });
    obj.respostas = safeParse_(obj.respostas, {});
    obj.correcao = safeParse_(obj.correcao, []);
    return obj;
  });
  return rows.reverse();
}

function safeParse_(value, fallback) {
  try {
    return JSON.parse(value);
  } catch (e) {
    return fallback;
  }
}

// ---------- Mapeamento de questões por disciplina ----------

function getMapSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(MAP_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(MAP_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(MAP_HEADERS);
  }
  return sheet;
}

function saveMapping_(payload) {
  var professor = String(payload.professor || "").trim();
  var codigo = String(payload.disciplina_codigo || "").trim();
  if (!professor || !codigo) throw new Error("Professor e disciplina são obrigatórios.");

  var questoes = (payload.questoes || [])
    .map(function (n) { return parseInt(n, 10); })
    .filter(function (n) { return n >= 1 && n <= 80; })
    .sort(function (a, b) { return a - b; });

  var notas = {};
  var rawNotas = payload.notas || {};
  questoes.forEach(function (n) {
    var t = String(rawNotas[n] || "").trim();
    if (t) notas[n] = t.slice(0, 2000);
  });

  var chave = professor + "|" + codigo;
  var row = [
    chave, professor, codigo, String(payload.disciplina_nome || ""),
    questoes.join(","), JSON.stringify(notas), new Date().toISOString()
  ];

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getMapSheet_();
    var values = sheet.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (values[i][0] === chave) {
        sheet.getRange(i + 1, 1, 1, row.length).setValues([row]);
        return rowToMapping_(row);
      }
    }
    sheet.appendRow(row);
    return rowToMapping_(row);
  } finally {
    lock.releaseLock();
  }
}

function rowToMapping_(row) {
  return {
    professor: row[1],
    disciplina_codigo: String(row[2]),
    disciplina_nome: row[3],
    questoes: String(row[4] || "").split(",").filter(String).map(Number),
    notas: safeParse_(row[5], {}),
    atualizado_em: row[6] instanceof Date ? row[6].toISOString() : String(row[6] || "")
  };
}

function listMappings_() {
  var sheet = getMapSheet_();
  var values = sheet.getDataRange().getValues();
  return values.slice(1).filter(function (r) { return r[0]; }).map(rowToMapping_);
}
