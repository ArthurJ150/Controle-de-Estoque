const SPREADSHEET_ID = "1SbP0uImiZ0sfx0vT1ms1bwNGUVIZdMB-tEykvBdm1Rg";
const SHEET_GID = 0;
const ABA_CLASSES = "_AcervoClasses";
// Informe o trecho da URL do Google Drive que aparece depois de /folders/.
const PASTA_IMAGENS_ID = "1ssUMcamxTOTwsBtqPMCpjJVhFIqoiLCI";
const TIPOS_CAMPO_CLASSE = ["texto", "texto_longo", "numero", "data", "selecao", "imagem"];
const CAMPOS = [
  { key: "id", header: "id", aliases: ["id"] },
  { key: "tipo", header: "Tipo", aliases: ["tipo"] },
  { key: "tamanho", header: "Tamanho", aliases: ["tamanho"] },
  { key: "descricao", header: "Descrição", aliases: ["descricao", "descricaodaroupa"] },
  { key: "cor", header: "Cor", aliases: ["cor", "corroupa"] },
  { key: "imagens", header: "imagens", aliases: ["imagens"] },
  { key: "responsavel", header: "Responsável", aliases: ["responsavel", "responsavelatual"] },
  { key: "cpf", header: "CPF", aliases: ["cpf"] },
  { key: "telefone", header: "Telefone", aliases: ["telefone", "telefonedapessoa", "telefonedoresponsavel"] },
  { key: "email", header: "Email", aliases: ["email"] },
  { key: "endereco", header: "Endereço", aliases: ["endereco"] },
  { key: "tipoPosse", header: "Tipo de posse", aliases: ["tipoposse", "tipodeposse", "posse"] },
  { key: "duracaoPosse", header: "Duração da Posse", aliases: ["duracaodaposse", "duracaoposse"] }
];

function doGet(evento) {
  const parametros = (evento && evento.parameter) || {};
  const callback = String(parametros.callback || "");
  const requestId = String(parametros.requestId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 100);
  try {
    let data;
    if (parametros.action === "classes") data = listarClasses_();
    else if (parametros.action === "items") data = listarItensClasse_(parametros.classId);
    else data = listarRoupas_();
    return responder_(callback, { ok: true, requestId: requestId, data: data });
  } catch (erro) {
    return responder_(callback, { ok: false, requestId: requestId, error: erro.message, codigo: erro.codigo || "" });
  }
}

function doPost(evento) {
  const parametros = (evento && evento.parameter) || {};
  const requestId = String(parametros.requestId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 100);
  const acoesPermitidas = ["create", "update", "delete", "createClass", "createItem", "updateItem", "deleteItem"];
  const acaoLog = acoesPermitidas.includes(parametros.action) ? parametros.action : "desconhecida";
  const inicio = Date.now();
  const avisos = [];
  let resultado;
  let bloqueio;
  let etapa = "inicio";

  function registrarEtapa(nome) {
    etapa = nome;
    console.info(JSON.stringify({ requestId: requestId, acao: acaoLog, etapa: etapa, duracaoMs: Date.now() - inicio }));
  }

  try {
    registrarEtapa("inicio");
    if (acaoLog === "desconhecida") throw new Error("Operação desconhecida.");

    registrarEtapa("aguardando_bloqueio");
    bloqueio = LockService.getScriptLock();
    bloqueio.waitLock(30000);
    registrarEtapa("lendo_payload");
    let dados;
    try {
      dados = parametros.payload ? JSON.parse(parametros.payload) : {};
    } catch {
      throw new Error("Os dados enviados não estão em um JSON válido.");
    }
    if (parametros.action === "createClass") {
      registrarEtapa("validando_classe");
      validarDefinicaoClasse_(dados);
      registrarEtapa("criando_classe");
      criarClasse_(dados);
    } else if (parametros.action === "createItem") {
      registrarEtapa("localizando_classe");
      const classe = obterClasse_(dados.classId);
      registrarEtapa("validando_dados");
      const valores = validarDadosClasse_(classe, dados.values);
      registrarEtapa("processando_imagens");
      classe.campos.forEach(campo => {
        if (campo.tipo === "imagem") valores[campo.id] = salvarImagem_(valores[campo.id], registrarEtapa, avisos);
      });
      registrarEtapa("gravando_planilha");
      inserirItemClasse_(classe, valores);
    } else if (parametros.action === "updateItem") {
      registrarEtapa("localizando_classe");
      const classe = obterClasse_(dados.classId);
      registrarEtapa("localizando_registro");
      const numeroLinha = validarLinhaClasse_(classe, parametros.id);
      registrarEtapa("validando_dados");
      const valores = validarDadosClasse_(classe, dados.values);
      registrarEtapa("processando_imagens");
      classe.campos.forEach(campo => {
        if (campo.tipo === "imagem") valores[campo.id] = salvarImagem_(valores[campo.id], registrarEtapa, avisos);
      });
      registrarEtapa("gravando_planilha");
      atualizarItemClasse_(classe, numeroLinha, valores, parametros.id);
    } else if (parametros.action === "deleteItem") {
      registrarEtapa("localizando_classe");
      const classe = obterClasse_(dados.classId);
      registrarEtapa("localizando_registro");
      const numeroLinha = validarLinhaClasse_(classe, parametros.id);
      registrarEtapa("gravando_planilha");
      classe.abaDados.deleteRow(numeroLinha);
    } else {
      registrarEtapa("abrindo_planilha");
      const planilha = obterPlanilha_();
      registrarEtapa("preparando_planilha");
      const colunas = obterColunas_(planilha);
      migrarTipoLegado_(planilha, colunas.tipo);
      garantirIds_(planilha, colunas.id);

      if (parametros.action === "create") {
        registrarEtapa("validando_dados");
        validarDadosRoupa_(dados);
        registrarEtapa("processando_imagem");
        dados.imagens = salvarImagem_(dados.imagens, registrarEtapa, avisos);
        registrarEtapa("preparando_registro");
        const linha = new Array(planilha.getLastColumn()).fill("");
        dados.id = String(obterProximoId_(planilha, colunas.id));
        CAMPOS.forEach(campo => linha[colunas[campo.key]] = String(dados[campo.key] || "").trim());
        registrarEtapa("gravando_planilha");
        planilha.appendRow(linha);
      } else if (parametros.action === "update") {
        registrarEtapa("localizando_registro");
        const numeroLinha = validarLinha_(parametros.id, planilha, colunas.id);
        registrarEtapa("validando_dados");
        validarDadosRoupa_(dados);
        registrarEtapa("processando_imagem");
        dados.imagens = salvarImagem_(dados.imagens, registrarEtapa, avisos);
        registrarEtapa("preparando_registro");
        dados.id = String(parametros.id);
        const linha = planilha.getRange(numeroLinha, 1, 1, planilha.getLastColumn()).getValues()[0];
        CAMPOS.forEach(campo => linha[colunas[campo.key]] = String(dados[campo.key] || "").trim());
        registrarEtapa("gravando_planilha");
        planilha.getRange(numeroLinha, 1, 1, linha.length).setValues([linha]);
      } else if (parametros.action === "delete") {
        registrarEtapa("localizando_registro");
        const numeroLinha = validarLinha_(parametros.id, planilha, colunas.id);
        registrarEtapa("gravando_planilha");
        planilha.deleteRow(numeroLinha);
      }
    }

    registrarEtapa("confirmando_gravacao");
    SpreadsheetApp.flush();
    registrarEtapa("concluido");
    resultado = { ok: true, requestId: requestId, avisos: avisos };
  } catch (erro) {
    console.error(JSON.stringify({ requestId: requestId, acao: acaoLog, etapa: etapa, duracaoMs: Date.now() - inicio }));
    resultado = { ok: false, requestId: requestId, error: erro.message };
  } finally {
    if (bloqueio && bloqueio.hasLock()) bloqueio.releaseLock();
  }

  return responderPost_(resultado, parametros.origemResposta);
}

function responderPost_(resultado, origemResposta) {
  const origem = String(origemResposta || "");
  const destino = /^https?:\/\/[^\s/?#]+$/.test(origem) ? origem : "*";
  const json = JSON.stringify(resultado).replace(/</g, "\\u003c");
  const destinoJson = JSON.stringify(destino).replace(/</g, "\\u003c");

  // O HTML Service cria um iframe interno. A resposta precisa alcançar a página do acervo.
  return HtmlService.createHtmlOutput(
    "<script>(function(){var janela=window.parent;while(janela){janela.postMessage(" + json + "," + destinoJson + ");" +
    "var pai=janela.parent;if(pai===janela)break;janela=pai;}})();</script>"
  ).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function validarDadosRoupa_(dados) {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    throw new Error("Os dados enviados são inválidos.");
  }

  dados.tipo = String(dados.tipo || dados.nome || dados.nomeroupa || "").trim();
  const camposObrigatorios = {
    tipo: { rotulo: "Tipo", limite: 100 },
    cor: { rotulo: "Cor", limite: 50 },
    tamanho: { rotulo: "Tamanho", limite: 30 },
    tipoPosse: { rotulo: "Posse ou empréstimo", limite: 40 },
    descricao: { rotulo: "Descrição e observações", limite: 1000 }
  };

  const campos = Object.assign({}, camposObrigatorios, {
    responsavel: { rotulo: "Responsável atual", limite: 100 },
    cpf: { rotulo: "CPF", limite: 14 },
    telefone: { rotulo: "Telefone", limite: 15 },
    email: { rotulo: "Email", limite: 254 },
    endereco: { rotulo: "Endereço", limite: 250 },
    duracaoPosse: { rotulo: "Duração da posse", limite: 100 }
  });

  Object.keys(campos).forEach(chave => {
    const campo = campos[chave];
    dados[chave] = String(dados[chave] || "").trim();
    if (camposObrigatorios[chave] && !dados[chave]) {
      throw new Error("O campo \"" + campo.rotulo + "\" é obrigatório.");
    }
    if (dados[chave].length > campo.limite) {
      throw new Error("O campo \"" + campo.rotulo + "\" excede o limite de " + campo.limite + " caracteres.");
    }
  });

  const tiposPossePermitidos = [
    "Disponível",
    "Empréstimo para evento único",
    "Empréstimo para temporada"
  ];
  if (!tiposPossePermitidos.includes(dados.tipoPosse)) {
    throw new Error("Selecione uma opção válida para posse ou empréstimo.");
  }
  const disponivel = normalizar_(dados.tipoPosse) === normalizar_("Disponível");
  if (disponivel && (dados.responsavel || dados.cpf || dados.telefone || dados.email || dados.endereco)) {
    throw new Error("Não informe dados de responsável enquanto a roupa estiver disponível.");
  }
  if (disponivel && dados.duracaoPosse) {
    throw new Error("A duração só pode ser informada quando a roupa estiver emprestada.");
  }
  if (!disponivel && (!dados.responsavel || !dados.telefone)) {
    throw new Error("Informe o responsável atual e o telefone para uma roupa emprestada.");
  }

  const telefone = dados.telefone;
  const digitosTelefone = telefone.replace(/\D/g, "");
  if (telefone && (!/^[0-9()+.\s-]+$/.test(telefone) || !/^\d{10,11}$/.test(digitosTelefone))) {
    throw new Error("Informe o DDD e um telefone com 10 ou 11 números, sem letras.");
  }
  if (dados.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) {
    throw new Error("Informe um email válido.");
  }
}

function validarDefinicaoClasse_(dados) {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    throw new Error("Os dados da classe são inválidos.");
  }
  dados.nome = String(dados.nome || "").trim();
  if (!dados.nome || dados.nome.length > 60) {
    throw new Error("Informe um nome de classe com até 60 caracteres.");
  }
  if (normalizar_(dados.nome) === normalizar_("Roupas")) {
    throw new Error("O nome Roupas já pertence à classe existente.");
  }
  if (!Array.isArray(dados.campos) || !dados.campos.length || dados.campos.length > 30) {
    throw new Error("Adicione de 1 a 30 campos à classe.");
  }

  const ids = new Set();
  dados.campos = dados.campos.map((campo, indice) => {
    if (!campo || typeof campo !== "object" || Array.isArray(campo)) {
      throw new Error("A definição de um campo é inválida.");
    }
    const id = String(campo.id || "");
    const rotulo = String(campo.rotulo || "").trim();
    const tipo = String(campo.tipo || "");
    if (id !== "campo_" + (indice + 1) || ids.has(id)) {
      throw new Error("Os identificadores dos campos são inválidos.");
    }
    if (!rotulo || rotulo.length > 80) {
      throw new Error("Cada campo precisa de um rótulo com até 80 caracteres.");
    }
    if (!TIPOS_CAMPO_CLASSE.includes(tipo)) {
      throw new Error("Um campo usa um tipo não permitido.");
    }
    ids.add(id);
    const campoValidado = { id: id, rotulo: rotulo, tipo: tipo, obrigatorio: campo.obrigatorio === true };
    if (tipo === "selecao") {
      if (!Array.isArray(campo.opcoes) || !campo.opcoes.length || campo.opcoes.length > 50) {
        throw new Error("Cada campo de seleção precisa de 1 a 50 opções.");
      }
      campoValidado.opcoes = campo.opcoes.map(opcao => String(opcao || "").trim());
      if (campoValidado.opcoes.some(opcao => !opcao || opcao.length > 100)) {
        throw new Error("As opções de seleção devem ter entre 1 e 100 caracteres.");
      }
      if (new Set(campoValidado.opcoes.map(normalizar_)).size !== campoValidado.opcoes.length) {
        throw new Error("As opções de cada campo de seleção devem ser únicas.");
      }
    }
    return campoValidado;
  });
}

function obterAbaClasses_(criar) {
  const arquivo = obterArquivoPlanilha_();
  let aba = arquivo.getSheetByName(ABA_CLASSES);
  if (aba && aba.getLastRow()) {
    const cabecalhos = aba.getRange(1, 1, 1, 4).getDisplayValues()[0].map(normalizar_);
    if (cabecalhos.join("|") !== ["id", "nome", "campos", "aba"].join("|")) {
      throw new Error("A aba reservada para as classes existe com um formato inesperado.");
    }
  }
  if (!aba && criar) aba = arquivo.insertSheet(ABA_CLASSES);
  if (aba && criar && !aba.getLastRow()) {
    aba.appendRow(["id", "nome", "campos", "aba"]);
  }
  return aba;
}

function lerCamposClasse_(valor) {
  let campos;
  try {
    campos = JSON.parse(String(valor || "[]"));
  } catch {
    throw new Error("A configuração de campos de uma classe está inválida.");
  }
  if (!Array.isArray(campos)) throw new Error("A configuração de campos de uma classe está inválida.");
  return campos;
}

function listarClasses_() {
  const aba = obterAbaClasses_(false);
  if (!aba || aba.getLastRow() < 2) return [];
  return aba.getRange(2, 1, aba.getLastRow() - 1, 4).getValues()
    .filter(linha => linha[0] && linha[1] && linha[3])
    .map(linha => ({
      id: String(linha[0]),
      nome: String(linha[1]),
      campos: lerCamposClasse_(linha[2]),
      aba: String(linha[3])
    }));
}

function obterClasse_(id) {
  const classeId = String(id || "").trim();
  const classe = listarClasses_().find(item => item.id === classeId);
  if (!classe) throw new Error("A classe selecionada não existe. Atualize a lista de classes.");
  const aba = obterArquivoPlanilha_().getSheetByName(classe.aba);
  if (!aba) throw new Error("A aba de dados da classe não foi encontrada.");
  classe.abaDados = aba;
  return classe;
}

function criarClasse_(dados) {
  const classes = listarClasses_();
  if (classes.some(classe => normalizar_(classe.nome) === normalizar_(dados.nome)) ||
      normalizar_(dados.nome) === normalizar_("Roupas")) {
    throw new Error("Já existe uma classe com esse nome.");
  }
  const planilha = obterArquivoPlanilha_();
  const abaClasses = obterAbaClasses_(true);
  const id = Utilities.getUuid();
  const nomeAba = "OBJ_" + id.replace(/-/g, "");
  const abaDados = planilha.insertSheet(nomeAba);
  abaDados.appendRow(["id"].concat(dados.campos.map(campo => campo.id)));
  abaClasses.appendRow([id, dados.nome, JSON.stringify(dados.campos), nomeAba]);
}

function listarItensClasse_(id) {
  const classe = obterClasse_(id);
  const ultimaLinha = classe.abaDados.getLastRow();
  if (ultimaLinha < 2) return [];
  const linhas = classe.abaDados.getRange(2, 1, ultimaLinha - 1, classe.campos.length + 1).getValues();
  const fusoHorario = obterArquivoPlanilha_().getSpreadsheetTimeZone();
  return linhas.filter(linha => linha[0]).map(linha => {
    const valores = {};
    classe.campos.forEach((campo, indice) => {
      const valor = linha[indice + 1];
      const eData = Object.prototype.toString.call(valor) === "[object Date]" && !Number.isNaN(valor.getTime());
      valores[campo.id] = campo.tipo === "data" && eData
        ? Utilities.formatDate(valor, fusoHorario, "yyyy-MM-dd")
        : valor === null || valor === undefined ? "" : String(valor);
    });
    return { id: String(linha[0]), values: valores };
  });
}

function validarDadosClasse_(classe, dados) {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    throw new Error("Os dados do registro são inválidos.");
  }
  const valores = {};
  classe.campos.forEach(campo => {
    const valorOriginal = dados[campo.id] === null || dados[campo.id] === undefined ? "" : String(dados[campo.id]).trim();
    const valor = valorOriginal;
    if (campo.obrigatorio && !valor) throw new Error("Preencha o campo \"" + campo.rotulo + "\".");
    if (campo.tipo !== "imagem" && valor.length > 5000) {
      throw new Error("O campo \"" + campo.rotulo + "\" excede o limite de 5000 caracteres.");
    }
    if (campo.tipo === "numero" && valor && !Number.isFinite(Number(valor))) {
      throw new Error("Informe um número válido no campo \"" + campo.rotulo + "\".");
    }
    if (campo.tipo === "data" && valor) {
      const partes = valor.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const data = partes ? new Date(Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]))) : null;
      if (!data || data.toISOString().slice(0, 10) !== valor) {
        throw new Error("Informe uma data válida no campo \"" + campo.rotulo + "\".");
      }
    }
    if (campo.tipo === "selecao" && valor && !campo.opcoes.includes(valor)) {
      throw new Error("Selecione uma opção válida no campo \"" + campo.rotulo + "\".");
    }
    if (campo.tipo === "texto" && valor.length > 500) {
      throw new Error("O campo \"" + campo.rotulo + "\" excede o limite de 500 caracteres.");
    }
    valores[campo.id] = valor;
  });
  return valores;
}

function inserirItemClasse_(classe, valores) {
  const linha = [Utilities.getUuid()].concat(classe.campos.map(campo => valores[campo.id] || ""));
  classe.abaDados.appendRow(linha);
}

function validarLinhaClasse_(classe, id) {
  const ultimaLinha = classe.abaDados.getLastRow();
  if (ultimaLinha < 2) throw new Error("O registro selecionado não existe mais. Atualize a lista.");
  const ids = classe.abaDados.getRange(2, 1, ultimaLinha - 1, 1).getDisplayValues().flat();
  const indice = ids.findIndex(valor => String(valor) === String(id || ""));
  if (indice < 0) throw new Error("O registro selecionado não existe mais. Atualize a lista.");
  return indice + 2;
}

function atualizarItemClasse_(classe, numeroLinha, valores, id) {
  const linha = [String(id)].concat(classe.campos.map(campo => valores[campo.id] || ""));
  classe.abaDados.getRange(numeroLinha, 1, 1, linha.length).setValues([linha]);
}

// Execute no editor com a conta de execução para verificar o acesso e solicitar autorizações pendentes.
// Esta verificação apenas lê a pasta; não cria arquivos nem altera compartilhamentos.
function verificarAcessoPastaImagens() {
  const pastaId = String(PASTA_IMAGENS_ID || "").trim();
  if (!pastaId) throw new Error("Configure PASTA_IMAGENS_ID com o ID da pasta do Google Drive para salvar imagens.");

  DriveApp.getFolderById(pastaId).getName();
  console.info(JSON.stringify({ etapa: "verificando_acesso_pasta", leituraPasta: true }));
  return { ok: true, leituraPasta: true };
}

function salvarImagem_(imagem, registrarEtapa = () => {}, avisos = []) {
  const valor = String(imagem || "").trim();
  if (!valor.startsWith("data:")) return valor;

  const correspondencia = valor.match(/^data:(image\/jpeg);base64,([a-zA-Z0-9+/]+=*)$/);
  if (!correspondencia) throw new Error("A imagem enviada não está em um formato válido.");
  if (correspondencia[2].length > 2800000) throw new Error("A imagem excede o tamanho máximo permitido.");

  const pastaId = String(PASTA_IMAGENS_ID || "").trim();
  if (!pastaId) throw new Error("Configure PASTA_IMAGENS_ID com o ID da pasta do Google Drive para salvar imagens.");

  registrarEtapa("acessando_pasta_imagens");
  let pasta;
  try {
    pasta = DriveApp.getFolderById(pastaId);
  } catch {
    throw new Error("Não foi possível acessar a pasta de imagens. Confira PASTA_IMAGENS_ID, as autorizações do Drive no editor do Apps Script e o acesso da conta de execução.");
  }

  const blob = Utilities.newBlob(
    Utilities.base64Decode(correspondencia[2]),
    correspondencia[1],
    "roupa-" + Utilities.getUuid() + ".jpg"
  );
  let arquivo;
  registrarEtapa("criando_imagem");
  try {
    arquivo = pasta.createFile(blob);
  } catch {
    throw new Error("Não foi possível salvar a imagem na pasta configurada. Verifique a permissão de edição da conta que executa o Apps Script e o espaço disponível no Drive.");
  }
  registrarEtapa("compartilhando_imagem");
  try {
    arquivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch {
    registrarEtapa("compartilhamento_restrito");
    avisos.push("A foto foi salva, mas o Drive não permitiu configurar o compartilhamento por link. A visualização depende das permissões existentes no Drive.");
  }
  return "https://drive.google.com/uc?export=view&id=" + arquivo.getId();
}

function responder_(callback, resultado) {
  const json = JSON.stringify(resultado).replace(/</g, "\\u003c");
  if (callback && /^[a-zA-Z_$][0-9a-zA-Z_$.]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + "(" + json + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function listarRoupas_() {
  const planilha = obterPlanilha_();
  const roupas = lerRoupas_(planilha);
  if (!roupas.some(roupa => !roupa.id)) return roupas;

  // Somente registros legados sem ID precisam de escrita durante a primeira leitura.
  const bloqueio = LockService.getScriptLock();
  if (!bloqueio.tryLock(1000)) {
    const erro = new Error("A planilha está ocupada preparando os registros. Tente carregar a lista novamente em alguns instantes.");
    erro.codigo = "PLANILHA_OCUPADA";
    throw erro;
  }
  try {
    const colunas = obterColunas_(planilha);
    migrarTipoLegado_(planilha, colunas.tipo);
    garantirIds_(planilha, colunas.id);
    SpreadsheetApp.flush();
    return lerRoupas_(planilha);
  } finally {
    bloqueio.releaseLock();
  }
}

function lerRoupas_(planilha) {
  const ultimaLinha = planilha.getLastRow();
  const ultimaColuna = planilha.getLastColumn();
  if (ultimaLinha < 2 || ultimaColuna === 0) return [];

  const linhas = planilha.getRange(1, 1, ultimaLinha, ultimaColuna).getValues();
  const cabecalhos = linhas[0].map(normalizar_);
  const colunas = {};
  CAMPOS.forEach(campo => {
    colunas[campo.key] = cabecalhos.findIndex(cabecalho => campo.aliases.includes(cabecalho));
  });
  const colunaNomeLegado = cabecalhos.findIndex(cabecalho => ["nome", "nomeroupa", "nomedaroupa"].includes(cabecalho));

  return linhas.slice(1).map(linha => {
    const roupa = {};
    CAMPOS.forEach(campo => roupa[campo.key] = String(linha[colunas[campo.key]] || "").trim());
    if (!roupa.tipo) roupa.tipo = String(linha[colunaNomeLegado] || "").trim();
    return roupa;
  }).filter(roupa => Object.keys(roupa).some(chave => chave !== "id" && roupa[chave]));
}

function obterPlanilha_() {
  const planilha = obterArquivoPlanilha_().getSheetById(SHEET_GID);
  if (!planilha) throw new Error("A aba configurada não foi encontrada na planilha.");
  return planilha;
}

function obterArquivoPlanilha_() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function obterColunas_(planilha) {
  let ultimaColuna = planilha.getLastColumn();
  if (ultimaColuna === 0) {
    planilha.getRange(1, 1).setValue("Tipo");
    ultimaColuna = 1;
  }

  const cabecalhos = planilha.getRange(1, 1, 1, ultimaColuna).getDisplayValues()[0];
  const normalizados = cabecalhos.map(normalizar_);
  const colunas = {};

  CAMPOS.forEach(campo => {
    let indice = normalizados.findIndex(cabecalho => campo.aliases.includes(cabecalho));
    if (indice === -1) {
      indice = cabecalhos.length;
      cabecalhos.push(campo.header);
      normalizados.push(normalizar_(campo.header));
      planilha.getRange(1, indice + 1).setValue(campo.header);
    }
    colunas[campo.key] = indice;
  });

  return colunas;
}

function migrarTipoLegado_(planilha, indiceColunaTipo) {
  const ultimaLinha = planilha.getLastRow();
  const ultimaColuna = planilha.getLastColumn();
  if (ultimaLinha < 2 || ultimaColuna === 0) return;

  const cabecalhos = planilha.getRange(1, 1, 1, ultimaColuna).getDisplayValues()[0].map(normalizar_);
  const indiceColunaNome = cabecalhos.findIndex(cabecalho =>
    ["nome", "nomeroupa", "nomedaroupa"].includes(cabecalho)
  );
  if (indiceColunaNome === -1 || indiceColunaNome === indiceColunaTipo) return;

  const linhas = planilha.getRange(2, 1, ultimaLinha - 1, ultimaColuna).getValues();
  linhas.forEach((linha, indice) => {
    const tipo = String(linha[indiceColunaTipo] || "").trim();
    const nomeLegado = String(linha[indiceColunaNome] || "").trim();
    if (!tipo && nomeLegado) {
      planilha.getRange(indice + 2, indiceColunaTipo + 1).setValue(nomeLegado);
    }
  });
}

function normalizar_(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function obterProximoId_(planilha, indiceColunaId) {
  const ultimaLinha = planilha.getLastRow();
  if (ultimaLinha < 2) return 1;
  const ids = planilha.getRange(2, indiceColunaId + 1, ultimaLinha - 1, 1).getValues().flat();
  const maiorId = ids.reduce((maior, id) => {
    const valor = Number(id);
    return Number.isSafeInteger(valor) && valor > maior ? valor : maior;
  }, 0);
  return maiorId + 1;
}

function garantirIds_(planilha, indiceColunaId) {
  const ultimaLinha = planilha.getLastRow();
  if (ultimaLinha < 2) return;

  const linhas = planilha.getRange(2, 1, ultimaLinha - 1, planilha.getLastColumn()).getValues();
  let proximoId = obterProximoId_(planilha, indiceColunaId);

  linhas.forEach((linha, indice) => {
    const id = String(linha[indiceColunaId] || "").trim();
    const temDados = linha.some((valor, indice) =>
      indice !== indiceColunaId && String(valor || "").trim() !== ""
    );
    if (!id && temDados) {
      planilha.getRange(indice + 2, indiceColunaId + 1).setValue(proximoId++);
    }
  });
}

function validarLinha_(id, planilha, indiceColunaId) {
  const ultimaLinha = planilha.getLastRow();
  const ids = ultimaLinha < 2
    ? []
    : planilha.getRange(2, indiceColunaId + 1, ultimaLinha - 1, 1).getValues().flat()
      .map(valor => String(valor || "").trim());
  const indice = ids.findIndex(valor => valor === String(id || "").trim());
  if (indice !== -1) return indice + 2;

  const numeroLinha = Number(id);
  if (Number.isInteger(numeroLinha) && numeroLinha >= 2 && numeroLinha <= ultimaLinha && !ids[numeroLinha - 2]) {
    return numeroLinha;
  }
  if (!Number.isInteger(numeroLinha) || numeroLinha < 1) {
    throw new Error("A roupa selecionada não existe mais. Atualize a lista.");
  }
  throw new Error("A roupa selecionada não existe mais. Atualize a lista.");
}
