const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const raiz = path.resolve(__dirname, "..");
const backend = fs.readFileSync(path.join(raiz, "scripts/AppsScript.gs"), "utf8");
const frontend = fs.readFileSync(path.join(raiz, "scripts/script.js"), "utf8");

function criarServidor() {
    const abas = new Map();
    const logs = [];
    let bloqueado = false;
    let sequenciaId = 0;

    function criarAba(nome) {
        const linhas = [];
        return {
            nome,
            linhas,
            getLastRow: () => linhas.length,
            getLastColumn: () => Math.max(0, ...linhas.map(linha => linha.length)),
            appendRow(linha) { linhas.push([...linha]); },
            deleteRow(numero) { linhas.splice(numero - 1, 1); },
            getRange(linha, coluna, quantidadeLinhas = 1, quantidadeColunas = 1) {
                const ler = () => Array.from({ length: quantidadeLinhas }, (_, i) =>
                    Array.from({ length: quantidadeColunas }, (_, j) => linhas[linha + i - 1]?.[coluna + j - 1] ?? "")
                );
                return {
                    getValues: ler,
                    getDisplayValues: () => ler().map(valores => valores.map(String)),
                    setValue(valor) {
                        while (linhas.length < linha) linhas.push([]);
                        linhas[linha - 1][coluna - 1] = valor;
                    },
                    setValues(valores) {
                        valores.forEach((valoresLinha, i) => {
                            while (linhas.length < linha + i) linhas.push([]);
                            valoresLinha.forEach((valor, j) => { linhas[linha + i - 1][coluna + j - 1] = valor; });
                        });
                    }
                };
            }
        };
    }

    const abaRoupas = criarAba("Roupas");
    abas.set("Roupas", abaRoupas);
    const planilha = {
        getSheetById: () => abaRoupas,
        getSpreadsheetTimeZone: () => "UTC",
        getSheetByName: nome => abas.get(nome) || null,
        insertSheet(nome) {
            if (abas.has(nome)) throw new Error("Já existe uma aba com esse nome.");
            const aba = criarAba(nome);
            abas.set(nome, aba);
            return aba;
        }
    };

    const contexto = vm.createContext({
        console: {
            info: texto => logs.push(JSON.parse(texto)),
            error: texto => logs.push(JSON.parse(texto))
        },
        SpreadsheetApp: {
            openById: () => planilha,
            flush() { assert.equal(bloqueado, true); }
        },
        LockService: {
            getScriptLock: () => ({
                waitLock() { bloqueado = true; },
                hasLock: () => bloqueado,
                releaseLock() { bloqueado = false; }
            })
        },
        Utilities: {
            getUuid: () => `ID-TESTE-${++sequenciaId}`,
            formatDate: data => data.toISOString().slice(0, 10),
            base64Decode: texto => Buffer.from(texto, "base64"),
            newBlob: (bytes, type, name) => ({ bytes, type, name })
        },
        DriveApp: {
            getFolderById: id => ({
                createFile: () => ({
                    setSharing() {},
                    getId: () => `IMAGEM-${id}`
                })
            }),
            Access: { ANYONE_WITH_LINK: "ANYONE_WITH_LINK" },
            Permission: { VIEW: "VIEW" }
        },
        HtmlService: {
            createHtmlOutput: html => ({ html, setXFrameOptionsMode() { return this; } }),
            XFrameOptionsMode: { ALLOWALL: "ALLOWALL" }
        },
        ContentService: {
            createTextOutput: texto => ({ texto, setMimeType() { return this; } }),
            MimeType: { JAVASCRIPT: "JAVASCRIPT", JSON: "JSON" }
        }
    });
    const codigo = backend.replace(/^const PASTA_IMAGENS_ID = .*;$/m,
        'const PASTA_IMAGENS_ID = "PASTA-TESTE";');
    vm.runInContext(codigo, contexto);

    function enviar(action, payload, id = "") {
        const saida = contexto.doPost({ parameter: {
            action, id, requestId: "teste-classe", origemResposta: "https://acervo.example",
            payload: JSON.stringify(payload)
        } });
        let resultado;
        const janela = { postMessage: valor => { resultado = valor; } };
        janela.parent = janela;
        vm.runInNewContext(saida.html.slice(8, -9), { window: { parent: janela } });
        assert.equal(bloqueado, false);
        return resultado;
    }

    function consultar(action, parametros = {}) {
        const saida = contexto.doGet({ parameter: { action, ...parametros, callback: "receber", requestId: "consulta-teste" } });
        let resultado;
        vm.runInNewContext(saida.texto, { receber: valor => { resultado = valor; } });
        return resultado;
    }

    return { abas, logs, contexto, enviar, consultar, abaRoupas };
}

const camposInstrumentos = [
    { id: "campo_1", rotulo: "Nome", tipo: "texto", obrigatorio: true },
    { id: "campo_2", rotulo: "Estado", tipo: "selecao", obrigatorio: true, opcoes: ["Em uso", "Em manutenção"] },
    { id: "campo_3", rotulo: "Aquisição", tipo: "data", obrigatorio: false },
    { id: "campo_4", rotulo: "Foto", tipo: "imagem", obrigatorio: false }
];

test("cria classe em uma aba própria sem modificar a aba legada de roupas", () => {
    const servidor = criarServidor();
    const resposta = servidor.enviar("createClass", { nome: "Instrumentos", campos: camposInstrumentos });
    assert.equal(resposta.ok, true, resposta.error);
    assert.equal(servidor.abaRoupas.getLastRow(), 0);
    const classes = servidor.consultar("classes");
    assert.equal(classes.ok, true);
    assert.equal(classes.data.length, 1);
    assert.equal(classes.data[0].nome, "Instrumentos");
    assert.deepEqual(Array.from(classes.data[0].campos, campo => campo.tipo), ["texto", "selecao", "data", "imagem"]);
    const aba = servidor.abas.get(classes.data[0].aba);
    assert.deepEqual(aba.linhas[0], ["id", "campo_1", "campo_2", "campo_3", "campo_4"]);
});

test("registros personalizados aceitam campos configurados e mantêm CRUD isolado por classe", () => {
    const servidor = criarServidor();
    servidor.enviar("createClass", { nome: "Instrumentos", campos: camposInstrumentos });
    const classe = servidor.consultar("classes").data[0];
    const valores = { campo_1: "Violino", campo_2: "Em uso", campo_3: "2026-03-15", campo_4: "" };
    assert.equal(servidor.enviar("createItem", { classId: classe.id, values: valores }).ok, true);
    const registros = servidor.consultar("items", { classId: classe.id });
    assert.equal(registros.ok, true);
    assert.equal(registros.data.length, 1);
    assert.equal(registros.data[0].values.campo_1, "Violino");
    const id = registros.data[0].id;
    servidor.abas.get(classe.aba).linhas[1][3] = new Date("2026-03-15T00:00:00.000Z");
    assert.equal(servidor.consultar("items", { classId: classe.id }).data[0].values.campo_3, "2026-03-15");

    const atualizacao = servidor.enviar("updateItem", {
        classId: classe.id,
        values: { ...valores, campo_2: "Em manutenção" }
    }, id);
    assert.equal(atualizacao.ok, true, atualizacao.error);
    assert.equal(servidor.consultar("items", { classId: classe.id }).data[0].values.campo_2, "Em manutenção");
    const exclusao = servidor.enviar("deleteItem", { classId: classe.id }, id);
    assert.equal(exclusao.ok, true, exclusao.error);
    assert.equal(servidor.consultar("items", { classId: classe.id }).data.length, 0);
    assert.equal(servidor.abaRoupas.getLastRow(), 0);
});

test("valida campos obrigatórios, opções e data antes de gravar", () => {
    const servidor = criarServidor();
    servidor.enviar("createClass", { nome: "Instrumentos", campos: camposInstrumentos });
    const classId = servidor.consultar("classes").data[0].id;
    for (const values of [
        { campo_1: "", campo_2: "Em uso", campo_3: "", campo_4: "" },
        { campo_1: "Violino", campo_2: "Desconhecido", campo_3: "", campo_4: "" },
        { campo_1: "Violino", campo_2: "Em uso", campo_3: "15/03/2026", campo_4: "" }
    ]) {
        const resposta = servidor.enviar("createItem", { classId, values });
        assert.equal(resposta.ok, false);
    }
    assert.equal(servidor.consultar("items", { classId }).data.length, 0);
});

test("armazena imagem personalizada no Drive e registra somente o endereço", () => {
    const servidor = criarServidor();
    servidor.enviar("createClass", { nome: "Instrumentos", campos: camposInstrumentos });
    const classId = servidor.consultar("classes").data[0].id;
    const resposta = servidor.enviar("createItem", {
        classId,
        values: { campo_1: "Violino", campo_2: "Em uso", campo_3: "", campo_4: "data:image/jpeg;base64,AA==" }
    });
    assert.equal(resposta.ok, true);
    const registro = servidor.consultar("items", { classId }).data[0];
    assert.equal(registro.values.campo_4, "https://drive.google.com/uc?export=view&id=IMAGEM-PASTA-TESTE");
});

test("não permite nome reservado, nomes duplicados ou esquema de campos inválido", () => {
    const servidor = criarServidor();
    assert.equal(servidor.enviar("createClass", { nome: "Roupas", campos: camposInstrumentos }).ok, false);
    assert.equal(servidor.enviar("createClass", { nome: "Instrumentos", campos: camposInstrumentos }).ok, true);
    assert.equal(servidor.enviar("createClass", { nome: " instrumentos ", campos: camposInstrumentos }).ok, false);
    assert.equal(servidor.enviar("createClass", {
        nome: "Cozinha",
        campos: [{ ...camposInstrumentos[0], id: "campo_2" }]
    }).ok, false);
    assert.equal(servidor.consultar("classes").data.length, 1);
});

test("classe e itens desconhecidos retornam erros sem alteração dos dados", () => {
    const servidor = criarServidor();
    const listagem = servidor.consultar("items", { classId: "INEXISTENTE" });
    assert.equal(listagem.ok, false);
    const exclusao = servidor.enviar("deleteItem", { classId: "INEXISTENTE" }, "1");
    assert.equal(exclusao.ok, false);
    assert.equal(servidor.abaRoupas.getLastRow(), 0);
});

test("consultas JSONP incluem a classe e limpam os callbacks após a resposta", async () => {
    const scripts = [];
    const timers = new Map();
    let timerId = 0;
    const contexto = vm.createContext({
        URL_API_PLANILHA: "https://script.google.com/macros/s/TESTE/exec",
        window: {
            setTimeout(callback) { timers.set(++timerId, callback); return timerId; },
            clearTimeout: id => timers.delete(id)
        },
        document: {
            createElement: () => ({ remove() { this.removido = true; } }),
            head: { appendChild: script => scripts.push(script) }
        }
    });
    const inicio = frontend.indexOf("const requisicoesListaJSONP =");
    const fim = frontend.indexOf("async function carregarDados(", inicio);
    vm.runInContext(frontend.slice(inicio, fim), contexto);

    const consulta = contexto.carregarItensJSONP("CLASSE-TESTE").then(registros => registros);
    const parametros = new URL(scripts[0].src).searchParams;
    assert.equal(parametros.get("action"), "items");
    assert.equal(parametros.get("classId"), "CLASSE-TESTE");
    const [objeto, propriedade] = parametros.get("callback").split(".");
    contexto.window[objeto][propriedade]({
        ok: true,
        requestId: parametros.get("requestId"),
        data: [{ id: "REGISTRO-TESTE", values: { campo_1: "Violino" } }]
    });
    const registros = await consulta;
    assert.equal(registros[0].values.campo_1, "Violino");
    assert.equal(scripts[0].removido, true);
    assert.equal(timers.size, 0);
    assert.equal(vm.runInContext("requisicoesListaJSONP.size", contexto), 0);
});

test("classes sem campos não quebram o gerenciamento nem podem ser abertas", () => {
    const lista = {
        children: [],
        replaceChildren() { this.children = []; },
        appendChild(item) { this.children.push(item); }
    };
    const document = {
        getElementById: () => lista,
        createElement: () => ({
            children: [],
            append(...items) { this.children.push(...items); },
            addEventListener(tipo, callback) { this[tipo] = callback; }
        })
    };
    const mensagens = [];
    const seletor = {
        value: "roupas",
        children: [],
        replaceChildren() { this.children = []; },
        appendChild(opcao) { this.children.push(opcao); }
    };
    const contexto = vm.createContext({
        document,
        classesDisponiveis: [
            { id: "classe-valida", nome: "Instrumentos", campos: [{ id: "campo_1" }] },
            { id: "classe-invalida", nome: "Antiga" }
        ],
        classeAtualId: "roupas",
        slClasseAtual: seletor,
        interfaceRoupa: { mostrarStatus: (mensagem, erro) => mensagens.push({ mensagem, erro }) }
    });
    const inicio = frontend.indexOf("function atualizarSeletorClasses() {");
    const fim = frontend.indexOf("\nfunction adicionarCampoDefinicaoClasse()", inicio);
    vm.runInContext(frontend.slice(inicio, fim), contexto);

    contexto.atualizarSeletorClasses();
    assert.deepEqual(seletor.children.map(opcao => opcao.value), ["roupas", "classe-valida"]);
    contexto.renderizarClasses();
    assert.equal(lista.children.length, 3);
    assert.equal(lista.children[1].children[1].textContent, "1 campo(s) configurado(s).");
    assert.equal(lista.children[1].children[2].disabled, false);
    assert.match(lista.children[2].children[1].textContent, /Publique a versão atual do Apps Script/);
    assert.equal(lista.children[2].children[2].disabled, true);

    contexto.selecionarClasse("classe-invalida");
    assert.equal(contexto.classeAtualId, "roupas");
    assert.match(mensagens[0].mensagem, /Publique a versão atual do Apps Script/);
    assert.equal(mensagens[0].erro, true);

    contexto.classeAtualId = "classe-valida";
    contexto.renderizarClasses();
    assert.match(lista.children[1].className, /classe-em-uso/);
    assert.equal(lista.children[1].children[2].textContent, "Em uso");
    assert.equal(lista.children[1].children[2].disabled, true);
});

test("a busca de classes reutiliza a normalização dos registros entre filtros", () => {
    const lista = {
        children: [],
        replaceChildren() { this.children = []; },
        appendChild(item) { this.children.push(item); }
    };
    const contexto = vm.createContext({
        indiceBuscaRegistrosClasse: new WeakMap(),
        inBuscaClasse: { value: "ausente" },
        classeSelecionada: () => ({ campos: [] }),
        registrosClasse: [
            { values: { campo_1: "Violino", campo_2: "Em uso" } },
            { values: { campo_1: "Piano", campo_2: "Em manutenção" } }
        ],
        outListaClasse: lista,
        document: { createElement: () => ({}) }
    });
    const inicioNormalizacao = frontend.indexOf("function normalizarCabecalho(");
    const fimNormalizacao = frontend.indexOf("\nfunction separarLinhaCSV(", inicioNormalizacao);
    const inicioRenderizacao = frontend.indexOf("function renderizarItensClasse(");
    const fimRenderizacao = frontend.indexOf("\nasync function excluirRegistroClasse(", inicioRenderizacao);
    vm.runInContext(
        frontend.slice(inicioNormalizacao, fimNormalizacao) +
        frontend.slice(inicioRenderizacao, fimRenderizacao),
        contexto
    );
    const normalizarOriginal = contexto.normalizarCabecalho;
    let chamadas = 0;
    contexto.normalizarCabecalho = valor => {
        chamadas++;
        return normalizarOriginal(valor);
    };

    contexto.renderizarItensClasse();
    assert.equal(chamadas, 3);
    chamadas = 0;
    contexto.inBuscaClasse.value = "sem resultado";
    contexto.renderizarItensClasse();
    assert.equal(chamadas, 1);
});
