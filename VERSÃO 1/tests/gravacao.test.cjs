const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const raiz = path.resolve(__dirname, "..");
const frontend = fs.readFileSync(path.join(raiz, "scripts/script.js"), "utf8");
const backend = fs.readFileSync(path.join(raiz, "scripts/AppsScript.gs"), "utf8");
const ORIGEM_APP = "https://acervo.example";
const ORIGEM_GOOGLE = "https://n-teste-script.googleusercontent.com";
const roupaValida = {
    tipo: "Camisa fictícia",
    cor: "Azul",
    tamanho: "M",
    descricao: "Registro usado somente na planilha simulada",
    tipoPosse: "Disponível",
    imagens: ""
};

function trecho(inicio, fim) {
    const a = frontend.indexOf(inicio);
    const b = frontend.indexOf(fim, a);
    assert.ok(a !== -1 && b > a, `Trecho não encontrado: ${inicio}`);
    return frontend.slice(a, b);
}

function executarResposta(saida, janelaPai) {
    assert.ok(saida.html.startsWith("<script>"));
    vm.runInNewContext(saida.html.slice(8, -9), { window: { parent: janelaPai } });
}

function criarServidor(opcoes = {}) {
    const linhas = [];
    const logs = [];
    const pastasConsultadas = [];
    const arquivosCriados = [];
    const eventosBloqueio = [];
    let bloqueado = false;
    let arquivos = 0;
    let acessos = 0;
    let tentativasBloqueio = 0;
    let confirmacoes = 0;

    const planilha = {
        getLastRow: () => linhas.length,
        getLastColumn: () => Math.max(0, ...linhas.map(linha => linha.length)),
        appendRow(linha) {
            if (opcoes.falhaGravacao) throw new Error("Falha simulada ao gravar.");
            linhas.push([...linha]);
        },
        deleteRow(numero) {
            if (opcoes.falhaGravacao) throw new Error("Falha simulada ao gravar.");
            linhas.splice(numero - 1, 1);
        },
        getRange(linha, coluna, quantidadeLinhas = 1, quantidadeColunas = 1) {
            const ler = () => Array.from({ length: quantidadeLinhas }, (_, i) =>
                Array.from({ length: quantidadeColunas }, (_, j) => linhas[linha + i - 1]?.[coluna + j - 1] ?? "")
            );
            return {
                getValues: ler,
                getDisplayValues: () => ler().map(valores => valores.map(valor =>
                    opcoes.formatarId && typeof valor === "number" ? String(valor).padStart(4, "0") : String(valor)
                )),
                setValue(valor) {
                    while (linhas.length < linha) linhas.push([]);
                    linhas[linha - 1][coluna - 1] = valor;
                },
                setValues(valores) {
                    if (opcoes.falhaGravacao) throw new Error("Falha simulada ao gravar.");
                    valores.forEach((valoresLinha, i) => valoresLinha.forEach((valor, j) => {
                        while (linhas.length < linha + i) linhas.push([]);
                        linhas[linha + i - 1][coluna + j - 1] = valor;
                    }));
                }
            };
        }
    };

    const contexto = vm.createContext({
        console: {
            info: texto => logs.push({ nivel: "info", ...JSON.parse(texto) }),
            error: texto => logs.push({ nivel: "error", ...JSON.parse(texto) })
        },
        SpreadsheetApp: {
            flush() {
                assert.equal(bloqueado, true, "As alterações devem ser confirmadas antes de liberar o bloqueio.");
                eventosBloqueio.push("flush");
                confirmacoes++;
                if (opcoes.falhaConfirmacao) throw new Error("Falha simulada ao confirmar alterações.");
            },
            openById() {
                acessos++;
                if (opcoes.semPermissao) throw new Error("Sem permissão para acessar a planilha simulada.");
                return { getSheetById: () => planilha };
            }
        },
        LockService: {
            getScriptLock: () => ({
                waitLock(tempo) {
                    assert.equal(tempo, 30000);
                    tentativasBloqueio++;
                    if (opcoes.bloqueioOcupado) throw new Error("Bloqueio ocupado.");
                    eventosBloqueio.push("adquirido");
                    bloqueado = true;
                },
                tryLock(tempo) {
                    assert.equal(tempo, 1000);
                    tentativasBloqueio++;
                    if (opcoes.bloqueioOcupado) return false;
                    eventosBloqueio.push("adquirido");
                    bloqueado = true;
                    return true;
                },
                hasLock: () => bloqueado,
                releaseLock() { eventosBloqueio.push("liberado"); bloqueado = false; }
            })
        },
        HtmlService: {
            createHtmlOutput: html => ({ html, setXFrameOptionsMode() { return this; } }),
            XFrameOptionsMode: { ALLOWALL: "ALLOWALL" }
        },
        ContentService: {
            createTextOutput: texto => ({ texto, setMimeType() { return this; } }),
            MimeType: { JSON: "JSON", JAVASCRIPT: "JAVASCRIPT" }
        },
        Utilities: {
            base64Decode: texto => Buffer.from(texto, "base64"),
            newBlob: (bytes, tipo, nome) => ({ bytes, tipo, nome }),
            getUuid: () => "ARQUIVO-FICTICIO"
        },
        DriveApp: {
            createFile() {
                throw new Error("O teste não permite criar imagens fora da pasta configurada.");
            },
            getFolderById(id) {
                pastasConsultadas.push(id);
                if (opcoes.driveNegado) throw new Error("Acesso negado: DriveApp.");
                if (opcoes.pastaIndisponivel) throw new Error("Pasta inexistente ou inacessível na simulação.");
                return {
                    getName() {
                        if (opcoes.falhaLeituraPasta) throw new Error("Acesso negado: DriveApp.");
                        return "Nome privado da pasta fictícia";
                    },
                    createFile(blob) {
                        if (opcoes.falhaCriacaoImagem) throw new Error("Pasta sem permissão de edição na simulação.");
                        arquivos++;
                        arquivosCriados.push({ pastaId: id, blob });
                        return {
                            setSharing() {
                                if (opcoes.falhaCompartilhamento) throw new Error("Compartilhamento bloqueado na simulação.");
                            },
                            getId: () => "ID-FICTICIO"
                        };
                    }
                };
            },
            Access: { ANYONE_WITH_LINK: "ANYONE_WITH_LINK" },
            Permission: { VIEW: "VIEW" }
        }
    });
    assert.match(backend, /^const PASTA_IMAGENS_ID = .*;$/m);
    const codigoTeste = backend.replace(/^const PASTA_IMAGENS_ID = .*;$/m,
        () => `const PASTA_IMAGENS_ID = ${JSON.stringify(opcoes.pastaId ?? "PASTA-FICTICIA")};`);
    vm.runInContext(codigoTeste, contexto);

    function enviar(action, dados = {}, id = "", parametrosExtras = {}) {
        const parametros = {
            action, id, requestId: "teste_1", origemResposta: ORIGEM_APP,
            payload: JSON.stringify(dados), ...parametrosExtras
        };
        const saida = contexto.doPost({ parameter: parametros });
        let resultado;
        const pai = { postMessage(valor, destino) { resultado = valor; assert.equal(destino, ORIGEM_APP); } };
        pai.parent = pai;
        executarResposta(saida, pai);
        assert.equal(bloqueado, false, "O bloqueio deve ser liberado também em caso de erro.");
        return resultado;
    }

    return {
        contexto, linhas, logs, enviar, pastasConsultadas, arquivosCriados, eventosBloqueio,
        get arquivos() { return arquivos; },
        get acessos() { return acessos; },
        get tentativasBloqueio() { return tentativasBloqueio; },
        get confirmacoes() { return confirmacoes; },
        semear(registro) {
            const campos = vm.runInContext("CAMPOS", contexto);
            linhas.push(Array.from(campos, campo => campo.header));
            linhas.push(Array.from(campos, campo => registro[campo.key] ?? ""));
        },
        listar: () => contexto.listarRoupas_()
    };
}

function criarTransporte(aoEnviar = () => {}) {
    const ouvintes = new Set();
    const temporizadores = new Map();
    const elementos = new Set();
    let proximoTimer = 0;
    let formulario;
    let iframe;
    const pagina = {};
    pagina.parent = pagina;

    const contexto = vm.createContext({
        URL_API_PLANILHA: "https://script.google.com/macros/s/IMPLANTACAO-FICTICIA/exec",
        window: {
            location: { origin: ORIGEM_APP },
            setTimeout(callback, tempo) { temporizadores.set(++proximoTimer, { callback, tempo }); return proximoTimer; },
            clearTimeout: id => temporizadores.delete(id),
            addEventListener: (tipo, callback) => ouvintes.add(callback),
            removeEventListener: (tipo, callback) => ouvintes.delete(callback)
        },
        document: {
            body: { append: (...nos) => nos.forEach(no => elementos.add(no)) },
            createElement(tipo) {
                const no = { remove() { elementos.delete(no); } };
                if (tipo === "iframe") {
                    no.contentWindow = { parent: pagina };
                    iframe = no;
                }
                if (tipo === "form") {
                    no.campos = [];
                    no.appendChild = campo => no.campos.push(campo);
                    no.submit = () => aoEnviar(Object.fromEntries(no.campos.map(c => [c.name, c.value])), transporte);
                    formulario = no;
                }
                return no;
            }
        }
    });
    vm.runInContext(trecho("function mensagemDoIframe(", "async function executarAcao("), contexto);

    const transporte = {
        contexto, ouvintes, temporizadores, elementos, pagina,
        get iframe() { return iframe; },
        get formulario() { return formulario; },
        parametros: () => Object.fromEntries(formulario.campos.map(c => [c.name, c.value])),
        enviar: (acao, dados, id) => contexto.enviarAcaoAppsScript(acao, dados, id),
        responder(dados, origem = ORIGEM_GOOGLE, janela = { parent: iframe.contentWindow }) {
            for (const ouvir of [...ouvintes]) ouvir({ data: dados, origin: origem, source: janela });
        }
    };
    return transporte;
}

function criarLeitura(ler) {
    const mensagens = [];
    const renderizacoes = [];
    const contexto = vm.createContext({
        API_CONFIGURADA: true,
        btVerLista: {}, btPesquisar: {}, btExecutarPesquisa: {},
        interfaceRoupa: { mostrarStatus: (texto, erro = false) => mensagens.push({ texto, erro }) },
        carregarListaJSONP: ler,
        renderizarRoupas: mensagem => renderizacoes.push(mensagem),
        atualizarResumoAcervo() {}
    });
    vm.runInContext("let carregamentoEmAndamento = null; let dadosCarregados = false; let roupas = [];\n" +
        trecho("async function carregarDados(", "function renderizarRoupas("), contexto);
    return { contexto, mensagens, renderizacoes, roupas: () => vm.runInContext("roupas", contexto) };
}

function criarJSONP(aoConsultar = () => {}) {
    const scripts = [];
    const temporizadores = new Map();
    let proximoTimer = 0;
    const contexto = vm.createContext({
        URL_API_PLANILHA: "https://script.google.com/macros/s/IMPLANTACAO-FICTICIA/exec",
        window: {
            setTimeout(callback, tempo) { temporizadores.set(++proximoTimer, { callback, tempo }); return proximoTimer; },
            clearTimeout: id => temporizadores.delete(id)
        },
        document: {
            createElement: () => ({ remove() { this.removido = true; } }),
            head: { appendChild(script) { scripts.push(script); aoConsultar(script); } }
        }
    });
    vm.runInContext(trecho("const requisicoesListaJSONP =", "async function carregarDados("), contexto);
    return {
        contexto, scripts, temporizadores,
        consultar: () => contexto.carregarListaJSONP(),
        get pendentes() { return vm.runInContext("requisicoesListaJSONP.size", contexto); },
        parametros(indice = scripts.length - 1) { return new URL(scripts[indice].src).searchParams; },
        responder(dados, indice = scripts.length - 1) {
            const parametros = this.parametros(indice);
            const callback = parametros.get("callback").split(".");
            contexto.window[callback[0]][callback[1]]({ requestId: parametros.get("requestId"), ...dados });
        },
        dispararTimer(id) {
            const timer = temporizadores.get(id);
            assert.ok(timer);
            temporizadores.delete(id);
            timer.callback();
        }
    };
}

function criarVisualizacaoImagens() {
    class Elemento {
        constructor(tagName) {
            this.tagName = tagName;
            this.children = [];
            this.src = "";
            this._texto = "";
        }
        set textContent(valor) { this._texto = String(valor); this.children = []; }
        get textContent() { return this._texto + this.children.map(filho => filho.textContent).join(""); }
        appendChild(filho) { this.children.push(filho); return filho; }
        append(...filhos) {
            filhos.forEach(filho => this.appendChild(typeof filho === "string" ? { textContent: filho } : filho));
        }
        replaceChildren(...filhos) { this._texto = ""; this.children = []; this.append(...filhos); }
        removeAttribute(nome) { this[nome] = ""; }
    }
    const previaImagem = new Elemento("img");
    const statusImagem = new Elemento("span");
    const btRemoverImagem = new Elemento("button");
    const contexto = vm.createContext({
        URL,
        document: { createElement: tag => new Elemento(tag) },
        previaImagem, statusImagem, btRemoverImagem
    });
    vm.runInContext(trecho("function obterDadosImagem(", "function adicionarTextoCard("), contexto);
    vm.runInContext('let imagemAtual = "";\n' + trecho("function definirImagem(", "function removerImagem("), contexto);
    return {
        contexto, previaImagem, statusImagem, btRemoverImagem,
        dados: valor => contexto.obterDadosImagem(valor),
        atual: () => vm.runInContext("imagemAtual", contexto),
        card(valor) {
            const destino = new Elemento("div");
            contexto.adicionarImagemCard(destino, valor, "Camisa fictícia");
            return destino.children[0];
        }
    };
}

test("miniatura mantém acesso à foto original em uma nova aba", () => {
    const imagens = criarVisualizacaoImagens();
    const capa = imagens.card("https://drive.google.com/file/d/ARQUIVO-FICTICIO_123/view");
    const link = capa.children[1];
    assert.equal(link.href, "https://drive.google.com/file/d/ARQUIVO-FICTICIO_123/view");
    assert.equal(link.target, "_blank");
    assert.equal(link.rel, "noopener noreferrer");
    assert.match(link.title, /Camisa fictícia/);
});

test("links do Drive são convertidos em miniatura com alternativa de imagem", () => {
    const imagens = criarVisualizacaoImagens();
    const id = "ARQUIVO-FICTICIO_123";
    const links = [
        `https://drive.google.com/file/d/${id}/view?usp=drive_link`,
        `https://drive.google.com/file/d/${id}/preview`,
        `https://drive.google.com/uc?export=view&id=${id}`,
        `https://drive.google.com/open?id=${id}`,
        `https://drive.google.com/thumbnail?id=${id}&sz=w300`,
        `https://drive.usercontent.google.com/download?id=${id}&export=download`
    ];
    for (const link of links) {
        const dados = imagens.dados(link);
        assert.equal(dados.drive, true);
        assert.equal(dados.fontes.length, 2);
        const miniatura = new URL(dados.fontes[0]);
        assert.equal(miniatura.pathname, "/thumbnail");
        assert.equal(miniatura.searchParams.get("id"), id);
        assert.equal(miniatura.searchParams.get("sz"), "w1200");
        assert.equal(new URL(dados.fontes[1]).pathname, "/uc");
        assert.equal(new URL(dados.link).pathname, `/file/d/${id}/view`);
    }
});

test("chave de recurso do Drive é preservada nos endereços da foto", () => {
    const imagens = criarVisualizacaoImagens();
    const dados = imagens.dados("https://drive.google.com/file/d/ARQUIVO-FICTICIO/view?resourcekey=0-chave_FICTICIA");
    for (const endereco of [...dados.fontes, dados.link]) {
        assert.equal(new URL(endereco).searchParams.get("resourcekey"), "0-chave_FICTICIA");
    }
});

test("imagens externas são preservadas e domínios parecidos com Drive não são reescritos", () => {
    const imagens = criarVisualizacaoImagens();
    for (const link of ["https://imagens.example/foto.jpg", "https://drive.google.com.example/file/d/ARQUIVO/view"]) {
        const dados = imagens.dados(link);
        assert.equal(dados.drive, false);
        assert.equal(dados.fontes.length, 1);
        assert.equal(dados.fontes[0], link);
    }
});

test("links inválidos e protocolos executáveis não são usados nos cards", () => {
    const imagens = criarVisualizacaoImagens();
    for (const link of ["", "não é uma URL", "javascript:alert(1)", "data:image/svg+xml,<svg/>", "file:///foto.jpg"]) {
        const dados = imagens.dados(link);
        assert.equal(dados.fontes.length, 0);
        assert.equal(dados.link, "");
        const capa = imagens.card(link);
        assert.ok(!capa.children.some(filho => filho.tagName === "img"));
    }
});

test("card tenta miniatura e alternativa antes de oferecer abertura no Drive", () => {
    const imagens = criarVisualizacaoImagens();
    const capa = imagens.card("https://drive.google.com/file/d/ARQUIVO-FICTICIO/view");
    const imagem = capa.children[0];
    assert.equal(imagem.tagName, "img");
    assert.match(imagem.src, /\/thumbnail\?/);
    assert.equal(imagem.referrerPolicy, "no-referrer");
    assert.equal(imagem.alt, "Imagem de Camisa fictícia");
    assert.equal(imagem.loading, "lazy");
    imagem.onerror();
    assert.match(imagem.src, /\/uc\?/);
    assert.equal(capa.children[0], imagem);
    imagem.onerror();
    assert.equal(imagem.onerror, null);
    assert.equal(capa.children[0].textContent, "Não foi possível exibir a foto.");
    const link = capa.children[1];
    assert.equal(link.tagName, "a");
    assert.equal(link.textContent, "Abrir foto no Drive");
    assert.equal(link.target, "_blank");
    assert.equal(link.rel, "noopener noreferrer");
    assert.match(link.href, /\/file\/d\/ARQUIVO-FICTICIO\/view$/);
});

test("falha em imagem externa oferece seu link sem repetir a mesma requisição", () => {
    const imagens = criarVisualizacaoImagens();
    const capa = imagens.card("https://imagens.example/foto.jpg");
    capa.children[0].onerror();
    assert.equal(capa.children[1].textContent, "Abrir imagem");
    assert.equal(capa.children[1].href, "https://imagens.example/foto.jpg");
});

test("prévia da edição usa miniatura sem mudar a URL que será salva", () => {
    const imagens = criarVisualizacaoImagens();
    const original = "https://drive.google.com/uc?export=view&id=ARQUIVO-FICTICIO";
    imagens.contexto.definirImagem(original);
    assert.match(imagens.previaImagem.src, /\/thumbnail\?/);
    assert.equal(imagens.atual(), original);
    imagens.previaImagem.onerror();
    imagens.previaImagem.onerror();
    assert.equal(imagens.previaImagem.hidden, true);
    assert.equal(imagens.atual(), original);
    assert.equal(imagens.btRemoverImagem.hidden, false);
    assert.match(imagens.statusImagem.textContent, /Não foi possível exibir/);
    assert.equal(imagens.statusImagem.children.at(-1).textContent, "Abrir foto no Drive");
});

test("foto JPEG recém-preparada continua em memória e remoção limpa a prévia", () => {
    const imagens = criarVisualizacaoImagens();
    const foto = "data:image/jpeg;base64,AA==";
    imagens.contexto.definirImagem(foto);
    assert.equal(imagens.previaImagem.src, foto);
    assert.equal(imagens.previaImagem.hidden, false);
    assert.equal(imagens.atual(), foto);
    imagens.contexto.definirImagem("");
    assert.equal(imagens.previaImagem.src, "");
    assert.equal(imagens.previaImagem.hidden, true);
    assert.equal(imagens.previaImagem.onerror, null);
    assert.equal(imagens.atual(), "");
    assert.equal(imagens.statusImagem.textContent, "Nenhuma imagem selecionada.");
});

test("listagem comum lê registros mesmo quando o bloqueio está ocupado", () => {
    const servidor = criarServidor({ bloqueioOcupado: true });
    servidor.semear({ ...roupaValida, id: "1" });
    assert.equal(servidor.listar()[0].tipo, roupaValida.tipo);
    assert.equal(servidor.tentativasBloqueio, 0);
    assert.equal(servidor.confirmacoes, 0);
});

test("planilha vazia é lida sem criar cabeçalhos nem disputar bloqueio", () => {
    const servidor = criarServidor({ bloqueioOcupado: true });
    assert.equal(servidor.listar().length, 0);
    assert.equal(servidor.linhas.length, 0);
    assert.equal(servidor.tentativasBloqueio, 0);
});

test("IDs legados são normalizados sob bloqueio apenas quando necessário", () => {
    const servidor = criarServidor();
    servidor.linhas.push(["Nome da roupa", "Cor"], ["Vestido fictício", "Verde"]);
    const roupa = servidor.listar()[0];
    assert.equal(roupa.tipo, "Vestido fictício");
    assert.equal(roupa.id, "1");
    assert.equal(servidor.tentativasBloqueio, 1);
    assert.equal(servidor.confirmacoes, 1);
    assert.equal(servidor.listar()[0].id, "1");
    assert.equal(servidor.tentativasBloqueio, 1);
    assert.equal(servidor.linhas[1][0], "Vestido fictício");
});

test("nome legado com ID existente é listado sem modificar a planilha", () => {
    const servidor = criarServidor({ bloqueioOcupado: true });
    servidor.linhas.push(["id", "Nome", "Cor"], [7, "Camisa antiga", "Azul"]);
    assert.equal(servidor.listar()[0].tipo, "Camisa antiga");
    assert.equal(servidor.listar()[0].id, "7");
    assert.equal(servidor.linhas[0].length, 3);
    assert.equal(servidor.tentativasBloqueio, 0);
});

test("GET correlaciona a resposta JSONP e informa ocupação sem alterar registros legados", () => {
    const servidor = criarServidor({ bloqueioOcupado: true });
    servidor.linhas.push(["Nome"], ["Vestido fictício"]);
    const saida = servidor.contexto.doGet({ parameter: { callback: "receberListaRoupas", requestId: "lista_teste" } });
    let resposta;
    vm.runInNewContext(saida.texto, { receberListaRoupas: dados => { resposta = dados; } });
    assert.equal(resposta.ok, false);
    assert.equal(resposta.requestId, "lista_teste");
    assert.equal(resposta.codigo, "PLANILHA_OCUPADA");
    assert.equal(servidor.linhas[0].length, 1);
    assert.equal(servidor.confirmacoes, 0);
});

test("GET carrega a lista com o requestId da consulta", () => {
    const servidor = criarServidor({ bloqueioOcupado: true });
    servidor.semear({ ...roupaValida, id: "1" });
    const saida = servidor.contexto.doGet({ parameter: { callback: "receberListaRoupas", requestId: "lista_teste" } });
    let resposta;
    vm.runInNewContext(saida.texto, { receberListaRoupas: dados => { resposta = dados; } });
    assert.equal(resposta.ok, true);
    assert.equal(resposta.requestId, "lista_teste");
    assert.equal(resposta.data[0].tipo, roupaValida.tipo);
});

test("gravação é confirmada antes de liberar o bloqueio", () => {
    const servidor = criarServidor();
    assert.equal(servidor.enviar("create", roupaValida).ok, true);
    assert.deepEqual(servidor.eventosBloqueio.slice(-2), ["flush", "liberado"]);
    assert.equal(servidor.confirmacoes, 1);
});

test("falha ao confirmar a gravação não devolve sucesso e libera o bloqueio", () => {
    const servidor = criarServidor({ falhaConfirmacao: true });
    assert.equal(servidor.enviar("create", roupaValida).ok, false);
    assert.equal(servidor.logs.at(-1).etapa, "confirmando_gravacao");
    assert.equal(servidor.eventosBloqueio.at(-1), "liberado");
});

test("consulta JSONP usa receptor estável e remove apenas a solicitação concluída", async () => {
    const jsonp = criarJSONP();
    const resposta = jsonp.consultar();
    assert.equal(jsonp.parametros().get("callback"), "receberListaRoupas." + jsonp.parametros().get("requestId"));
    jsonp.responder({ ok: true, data: [{ id: "1" }] });
    assert.equal((await resposta)[0].id, "1");
    assert.equal(jsonp.pendentes, 0);
    assert.equal(jsonp.temporizadores.size, 0);
    assert.equal(jsonp.scripts[0].removido, true);
    assert.equal(typeof jsonp.contexto.window.receberListaRoupas[jsonp.parametros().get("requestId")], "function");
});

test("receptor JSONP aceita respostas de versões anteriores sem requestId no resultado", async () => {
    const jsonp = criarJSONP();
    const resposta = jsonp.consultar();
    jsonp.responder({ ok: true, data: [{ id: "1" }], requestId: undefined });
    assert.equal((await resposta)[0].id, "1");
    assert.equal(jsonp.pendentes, 0);
});

test("resposta JSONP depois do timeout é ignorada sem ReferenceError e sem afetar nova consulta", async () => {
    const jsonp = criarJSONP();
    const antiga = jsonp.consultar().then(() => null, erro => erro);
    const timerId = [...jsonp.temporizadores.keys()][0];
    assert.equal(jsonp.temporizadores.get(timerId).tempo, 60000);
    jsonp.dispararTimer(timerId);
    assert.match((await antiga).message, /Tempo esgotado/);
    const atual = jsonp.consultar();
    jsonp.responder({ ok: false, error: "Erro da consulta antiga" }, 0);
    assert.equal(jsonp.pendentes, 1);
    jsonp.responder({ ok: true, data: [{ id: "2" }] }, 1);
    assert.equal((await atual)[0].id, "2");
    assert.equal(jsonp.pendentes, 0);
    assert.equal(jsonp.temporizadores.size, 0);
});

test("ocupação da migração repete somente a leitura, com limite de três tentativas", async () => {
    const jsonp = criarJSONP();
    const resposta = jsonp.consultar().then(() => null, erro => erro);
    for (let tentativa = 0; tentativa < 3; tentativa++) {
        jsonp.responder({ ok: false, error: "Planilha ocupada", codigo: "PLANILHA_OCUPADA" });
        await new Promise(resolve => setImmediate(resolve));
        if (tentativa < 2) {
            const [id, timer] = [...jsonp.temporizadores.entries()][0];
            assert.equal(timer.tempo, 1000 * (tentativa + 1));
            jsonp.dispararTimer(id);
            await new Promise(resolve => setImmediate(resolve));
        }
    }
    assert.equal((await resposta).message, "Planilha ocupada");
    assert.equal(jsonp.scripts.length, 3);
    assert.equal(jsonp.pendentes, 0);
    assert.equal(jsonp.temporizadores.size, 0);
});

test("listagem completa se recupera após a liberação do bloqueio de migração", async () => {
    const opcoes = { bloqueioOcupado: true };
    const servidor = criarServidor(opcoes);
    servidor.linhas.push(["Nome", "Cor"], ["Vestido fictício", "Verde"]);
    const jsonp = criarJSONP(script => {
        const parametros = Object.fromEntries(new URL(script.src).searchParams);
        const saida = servidor.contexto.doGet({ parameter: parametros });
        vm.runInNewContext(saida.texto, { receberListaRoupas: jsonp.contexto.window.receberListaRoupas });
    });
    const consulta = jsonp.consultar();
    await new Promise(resolve => setImmediate(resolve));
    opcoes.bloqueioOcupado = false;
    const [timerId] = [...jsonp.temporizadores.keys()];
    jsonp.dispararTimer(timerId);
    const roupas = await consulta;
    assert.equal(roupas[0].tipo, "Vestido fictício");
    assert.equal(roupas[0].id, "1");
    assert.equal(jsonp.scripts.length, 2);
    assert.equal(jsonp.pendentes, 0);
    assert.equal(jsonp.temporizadores.size, 0);
    assert.equal(servidor.tentativasBloqueio, 2);
});

test("erros de rede e de conteúdo JSONP são apresentados sem repetição automática", async () => {
    for (const falha of ["rede", "dados", "servidor"]) {
        const jsonp = criarJSONP();
        const resposta = jsonp.consultar().then(() => null, erro => erro);
        if (falha === "rede") jsonp.scripts[0].onerror();
        else if (falha === "dados") jsonp.responder({ ok: true, data: {} });
        else jsonp.responder({ ok: false, error: "Falha de leitura simulada." });
        assert.ok(await resposta);
        assert.equal(jsonp.scripts.length, 1);
        assert.equal(jsonp.pendentes, 0);
        assert.equal(jsonp.temporizadores.size, 0);
    }
});

test("inclusão, edição e exclusão funcionam com resposta do iframe interno", async () => {
    const servidor = criarServidor();
    const transporte = criarTransporte((parametros, atual) => {
        const saida = servidor.contexto.doPost({ parameter: parametros });
        const interna = { parent: atual.iframe.contentWindow };
        atual.iframe.contentWindow.postMessage = () => {};
        atual.pagina.postMessage = (dados, destino) => {
            if (destino === ORIGEM_APP) atual.responder(dados, ORIGEM_GOOGLE, interna);
        };
        executarResposta(saida, atual.iframe.contentWindow);
    });

    assert.equal((await transporte.enviar("create", roupaValida)).ok, true);
    const id = servidor.listar()[0].id;
    assert.equal((await transporte.enviar("update", { ...roupaValida, tipo: "Camisa editada" }, id)).ok, true);
    assert.equal(servidor.listar()[0].tipo, "Camisa editada");
    assert.equal((await transporte.enviar("delete", null, id)).ok, true);
    assert.equal(servidor.listar().length, 0);
    assert.equal(transporte.ouvintes.size, 0);
    assert.equal(transporte.temporizadores.size, 0);
    assert.equal(transporte.elementos.size, 0);
});

test("empréstimo válido e imagem pequena são persistidos na simulação", () => {
    const servidor = criarServidor();
    const resposta = servidor.enviar("create", {
        ...roupaValida,
        tipoPosse: "Empréstimo para temporada",
        responsavel: "Pessoa fictícia",
        telefone: "00999999999",
        imagens: "data:image/jpeg;base64,AA=="
    });
    assert.equal(resposta.ok, true);
    assert.equal(servidor.arquivos, 1);
    assert.deepEqual(servidor.pastasConsultadas, ["PASTA-FICTICIA"]);
    assert.equal(servidor.arquivosCriados[0].pastaId, "PASTA-FICTICIA");
    assert.equal(servidor.arquivosCriados[0].blob.tipo, "image/jpeg");
    assert.match(servidor.listar()[0].imagens, /ID-FICTICIO$/);
    assert.equal(servidor.logs.at(-1).etapa, "concluido");
    assert.ok(!JSON.stringify(servidor.logs).includes("Pessoa fictícia"));
    assert.ok(!JSON.stringify(servidor.logs).includes("00999999999"));
    assert.ok(!JSON.stringify(servidor.logs).includes("base64"));
});

test("substituir uma imagem na edição também usa a pasta configurada", () => {
    const servidor = criarServidor({ pastaId: "PASTA-DESTINO-TESTE" });
    servidor.semear({ ...roupaValida, id: "1", imagens: "https://drive.google.com/uc?export=view&id=FOTO-ANTIGA" });
    const resposta = servidor.enviar("update", { ...roupaValida, imagens: "data:image/jpeg;base64,AA==" }, "1");
    assert.equal(resposta.ok, true);
    assert.deepEqual(servidor.pastasConsultadas, ["PASTA-DESTINO-TESTE"]);
    assert.equal(servidor.arquivosCriados[0].pastaId, "PASTA-DESTINO-TESTE");
    assert.match(servidor.listar()[0].imagens, /ID-FICTICIO$/);
});

test("imagem nova exige ID de pasta e não é salva em outro local quando falta configuração", () => {
    for (const pastaId of ["", "   "]) {
        const servidor = criarServidor({ pastaId });
        const resposta = servidor.enviar("create", { ...roupaValida, imagens: "data:image/jpeg;base64,AA==" });
        assert.equal(resposta.ok, false);
        assert.match(resposta.error, /Configure PASTA_IMAGENS_ID/);
        assert.equal(servidor.arquivos, 0);
        assert.equal(servidor.pastasConsultadas.length, 0);
        assert.equal(servidor.linhas.length, 1);
        assert.equal(servidor.logs.at(-1).etapa, "processando_imagem");
    }
});

test("pasta inacessível ou sem permissão de gravação devolve erro sem criar o registro", () => {
    const casos = [
        [{ pastaIndisponivel: true }, /Não foi possível acessar a pasta/, "acessando_pasta_imagens"],
        [{ driveNegado: true }, /autorizações do Drive/, "acessando_pasta_imagens"],
        [{ falhaCriacaoImagem: true }, /permissão de edição/, "criando_imagem"]
    ];
    for (const [opcoes, mensagem, etapa] of casos) {
        const servidor = criarServidor(opcoes);
        const resposta = servidor.enviar("create", { ...roupaValida, imagens: "data:image/jpeg;base64,AA==" });
        assert.equal(resposta.ok, false);
        assert.match(resposta.error, mensagem);
        assert.equal(servidor.arquivos, 0);
        assert.equal(servidor.linhas.length, 1);
        assert.equal(servidor.logs.at(-1).etapa, etapa);
        assert.ok(!JSON.stringify(servidor.logs).includes("PASTA-FICTICIA"));
    }
});

test("bloqueio no compartilhamento salva a imagem e o registro e devolve um aviso", () => {
    const servidor = criarServidor({ falhaCompartilhamento: true });
    const resposta = servidor.enviar("create", { ...roupaValida, imagens: "data:image/jpeg;base64,AA==" });
    assert.equal(resposta.ok, true);
    assert.equal(resposta.avisos.length, 1);
    assert.match(resposta.avisos[0], /foto foi salva.*não permitiu configurar o compartilhamento/);
    assert.equal(servidor.arquivos, 1);
    assert.equal(servidor.linhas.length, 2);
    assert.match(servidor.listar()[0].imagens, /ID-FICTICIO$/);
    assert.ok(servidor.logs.some(log => log.etapa === "compartilhamento_restrito"));
    assert.equal(servidor.logs.at(-1).etapa, "concluido");
});

test("substituição de foto com compartilhamento bloqueado também atualiza o registro", () => {
    const servidor = criarServidor({ falhaCompartilhamento: true });
    servidor.semear({ ...roupaValida, id: "1", imagens: "https://example.test/foto-antiga.jpg" });
    const resposta = servidor.enviar("update", { ...roupaValida, cor: "Verde", imagens: "data:image/jpeg;base64,AA==" }, "1");
    assert.equal(resposta.ok, true);
    assert.equal(resposta.avisos.length, 1);
    assert.equal(servidor.arquivos, 1);
    assert.equal(servidor.listar()[0].cor, "Verde");
    assert.match(servidor.listar()[0].imagens, /ID-FICTICIO$/);
});

test("verificação manual lê a pasta sem gravar arquivos, linhas ou nomes privados nos logs", () => {
    const servidor = criarServidor();
    const resposta = servidor.contexto.verificarAcessoPastaImagens();
    assert.equal(resposta.ok, true);
    assert.equal(resposta.leituraPasta, true);
    assert.equal(servidor.arquivos, 0);
    assert.equal(servidor.acessos, 0);
    assert.equal(servidor.linhas.length, 0);
    assert.equal(servidor.logs.at(-1).etapa, "verificando_acesso_pasta");
    assert.ok(!JSON.stringify(servidor.logs).includes("Nome privado"));
    assert.ok(!JSON.stringify(servidor.logs).includes("PASTA-FICTICIA"));
});

test("verificação manual não anuncia acesso quando a autorização ou leitura da pasta falha", () => {
    for (const opcoes of [{ driveNegado: true }, { falhaLeituraPasta: true }]) {
        const servidor = criarServidor(opcoes);
        assert.throws(() => servidor.contexto.verificarAcessoPastaImagens(), /Acesso negado: DriveApp/);
        assert.equal(servidor.logs.length, 0);
        assert.equal(servidor.arquivos, 0);
        assert.equal(servidor.acessos, 0);
    }
});

test("cadastro sem foto, URL existente, remoção de foto e exclusão dispensam acesso à pasta", () => {
    const servidor = criarServidor({ pastaId: "", pastaIndisponivel: true });
    assert.equal(servidor.enviar("create", roupaValida).ok, true);
    const id = servidor.listar()[0].id;
    const url = "https://drive.google.com/uc?export=view&id=FOTO-EXISTENTE";
    assert.equal(servidor.enviar("update", { ...roupaValida, imagens: url }, id).ok, true);
    assert.equal(servidor.listar()[0].imagens, url);
    assert.equal(servidor.enviar("update", { ...roupaValida, imagens: "" }, id).ok, true);
    assert.equal(servidor.listar()[0].imagens, "");
    assert.equal(servidor.enviar("delete", {}, id).ok, true);
    assert.equal(servidor.arquivos, 0);
    assert.equal(servidor.pastasConsultadas.length, 0);
});

test("editar e excluir encontram ID numérico com formatação 0001", () => {
    const servidor = criarServidor({ formatarId: true });
    servidor.semear({ ...roupaValida, id: 1 });
    const id = servidor.listar()[0].id;
    assert.equal(id, "1");
    assert.equal(servidor.enviar("update", { ...roupaValida, cor: "Verde" }, id).ok, true);
    assert.equal(servidor.listar()[0].cor, "Verde");
    assert.equal(servidor.enviar("delete", {}, id).ok, true);
    assert.equal(servidor.listar().length, 0);
});

test("falhas de acesso, bloqueio, validação, imagem e gravação identificam a etapa", () => {
    const casos = [
        [{ semPermissao: true }, roupaValida, "abrindo_planilha"],
        [{ bloqueioOcupado: true }, roupaValida, "aguardando_bloqueio"],
        [{}, { ...roupaValida, tipo: "" }, "validando_dados"],
        [{ falhaGravacao: true }, roupaValida, "gravando_planilha"]
    ];
    for (const [opcoes, dados, etapa] of casos) {
        const servidor = criarServidor(opcoes);
        const resposta = servidor.enviar("create", dados);
        assert.equal(resposta.ok, false);
        assert.ok(resposta.error);
        assert.equal(servidor.logs.at(-1).nivel, "error");
        assert.equal(servidor.logs.at(-1).etapa, etapa);
        assert.equal(servidor.linhas.length <= 1, true);
    }
});

test("JSON inválido não devolve ou registra trechos da imagem", () => {
    const servidor = criarServidor();
    const resposta = servidor.enviar("create", {}, "", { payload: '{"imagens":"data:image/jpeg;base64,CONTEUDO_PRIVADO' });
    assert.equal(resposta.ok, false);
    assert.match(resposta.error, /JSON válido/);
    assert.ok(!JSON.stringify(resposta).includes("CONTEUDO_PRIVADO"));
    assert.ok(!JSON.stringify(servidor.logs).includes("CONTEUDO_PRIVADO"));
    assert.equal(servidor.acessos, 0);
});

test("ação desconhecida não acessa a planilha nem registra o valor enviado", () => {
    const servidor = criarServidor();
    assert.equal(servidor.enviar("CONTEUDO_PRIVADO").ok, false);
    assert.equal(servidor.acessos, 0);
    assert.ok(!JSON.stringify(servidor.logs).includes("CONTEUDO_PRIVADO"));
});

test("o erro do servidor chega à interface sem esperar o timeout", async () => {
    const transporte = criarTransporte();
    const resultado = transporte.enviar("update", roupaValida, "1").then(() => null, erro => erro);
    transporte.responder({ requestId: transporte.parametros().requestId, ok: false, error: "Sem permissão de escrita." });
    assert.equal((await resultado).message, "Sem permissão de escrita.");
    assert.equal(transporte.temporizadores.size, 0);
});

test("respostas de outras origens, janelas, solicitações e formatos são rejeitadas", async () => {
    const transporte = criarTransporte();
    const resultado = transporte.enviar("create", roupaValida);
    const resposta = { requestId: transporte.parametros().requestId, ok: true };
    transporte.responder(resposta, "https://site-alheio.example");
    transporte.responder(resposta, ORIGEM_GOOGLE, { parent: transporte.pagina });
    transporte.responder({ ...resposta, requestId: "outra_solicitacao" });
    transporte.responder({ ...resposta, ok: "true" });
    assert.equal(transporte.ouvintes.size, 1);
    assert.equal(transporte.elementos.size, 2);
    transporte.responder(resposta);
    assert.equal((await resultado).ok, true);
});

test("timeout de 90 segundos limpa o envio sem repetir a operação", async () => {
    let envios = 0;
    const transporte = criarTransporte(() => envios++);
    const resultado = transporte.enviar("create", roupaValida).then(() => null, erro => erro);
    const timer = [...transporte.temporizadores.values()][0];
    assert.equal(timer.tempo, 90000);
    timer.callback();
    assert.match((await resultado).message, /Tempo esgotado/);
    assert.equal(envios, 1);
    assert.equal(transporte.ouvintes.size, 0);
    assert.equal(transporte.elementos.size, 0);
    assert.equal(transporte.temporizadores.size, 0);
});

test("falha ao submeter o formulário também remove iframe e temporizador", async () => {
    const transporte = criarTransporte(() => { throw new Error("Falha simulada no navegador."); });
    await assert.rejects(transporte.enviar("create", roupaValida), /Não foi possível enviar/);
    assert.equal(transporte.ouvintes.size, 0);
    assert.equal(transporte.elementos.size, 0);
    assert.equal(transporte.temporizadores.size, 0);
});

test("resposta alcança a página do acervo mesmo quando ela também está embutida", () => {
    const servidor = criarServidor();
    const resposta = { ok: true, requestId: "teste_1" };
    const saida = servidor.contexto.responderPost_(resposta, ORIGEM_APP);
    let recebidas = 0;
    const topo = { postMessage() {} }; topo.parent = topo;
    const acervo = { parent: topo, postMessage(valor, destino) {
        assert.equal(valor.requestId, "teste_1");
        assert.equal(destino, ORIGEM_APP);
        recebidas++;
    } };
    const intermediaria = { parent: acervo, postMessage() {} };
    executarResposta(saida, intermediaria);
    assert.equal(recebidas, 1);
});

test("resposta HTML escapa conteúdo que poderia fechar a tag script", () => {
    const servidor = criarServidor();
    const erro = "Falha </script><script>conteudo</script>";
    const saida = servidor.contexto.responderPost_({ ok: false, requestId: "teste_1", error: erro }, ORIGEM_APP);
    assert.equal((saida.html.match(/<\/script>/g) || []).length, 1);
    let recebido;
    const pai = { postMessage: valor => { recebido = valor; } }; pai.parent = pai;
    executarResposta(saida, pai);
    assert.equal(recebido.error, erro);
});

test("leitura forçada atualiza dados em memória e informa falhas", async () => {
    let chamadas = 0;
    let falhar = false;
    const leitura = criarLeitura(async () => {
        chamadas++;
        if (falhar) throw new Error("Falha simulada de leitura.");
        return [{ id: "1", tipo: `Versão ${chamadas}` }];
    });
    assert.equal(await leitura.contexto.carregarDados(), true);
    assert.equal(await leitura.contexto.carregarDados(), true);
    assert.equal(chamadas, 1);
    assert.equal(await leitura.contexto.carregarDados(true), true);
    assert.equal(leitura.roupas()[0].tipo, "Versão 2");
    falhar = true;
    assert.equal(await leitura.contexto.carregarDados(true), false);
    assert.equal(leitura.mensagens.at(-1).erro, true);
    assert.equal(leitura.roupas()[0].tipo, "Versão 2");
    assert.match(leitura.renderizacoes.at(-1), /lista não foi carregada/);
});

test("recarga após salvar aguarda a leitura anterior e depois faz uma nova consulta", async () => {
    let concluir;
    let chamadas = 0;
    const leitura = criarLeitura(() => {
        chamadas++;
        if (chamadas === 1) return new Promise(resolve => { concluir = resolve; });
        return Promise.resolve([{ id: "1", tipo: "Depois da gravação" }]);
    });
    const anterior = leitura.contexto.carregarDados();
    const posterior = leitura.contexto.carregarDados(true);
    concluir([{ id: "1", tipo: "Antes da gravação" }]);
    await Promise.all([anterior, posterior]);
    assert.equal(chamadas, 2);
    assert.equal(leitura.roupas()[0].tipo, "Depois da gravação");
});

test("botão Lista solicita uma leitura nova", () => {
    let aoClicar;
    let atualizar;
    const contexto = vm.createContext({
        classeAtualId: "roupas",
        btVerLista: { addEventListener: (tipo, callback) => { aoClicar = callback; } },
        interfaceRoupa: { mostrarLista() {} },
        carregarDados: valor => { atualizar = valor; }
    });
    vm.runInContext(trecho('btVerLista.addEventListener("click"', 'btCancelarEdicao.addEventListener("click"'), contexto);
    aoClicar();
    assert.equal(atualizar, true);
});

test("gravação confirmada com falha na recarga não termina com sucesso silencioso", async () => {
    const mensagens = [];
    const contexto = vm.createContext({
        btSalvarRoupa: {},
        interfaceRoupa: { mostrarLista() {}, mostrarStatus: (texto, erro = false) => mensagens.push({ texto, erro }) },
        enviarAcaoAppsScript: async () => ({ ok: true }),
        limparFormulario() {},
        carregarDados: async () => false
    });
    vm.runInContext(trecho("async function executarAcao(", "adicionarCampoDefinicaoClasse();"), contexto);
    await contexto.executarAcao("create", roupaValida);
    assert.equal(mensagens.at(-1).erro, true);
    assert.match(mensagens.at(-1).texto, /salva.*não foi possível recarregar/);
    assert.equal(contexto.btSalvarRoupa.disabled, false);
});

test("interface informa compartilhamento restrito após gravar, inclusive se a recarga falhar", async () => {
    const aviso = "A foto foi salva, mas o Drive não permitiu configurar o compartilhamento por link.";
    for (const atualizou of [true, false]) {
        const mensagens = [];
        const contexto = vm.createContext({
            btSalvarRoupa: {},
            interfaceRoupa: { mostrarLista() {}, mostrarStatus: (texto, erro = false) => mensagens.push({ texto, erro }) },
            enviarAcaoAppsScript: async () => ({ ok: true, avisos: [aviso] }),
            limparFormulario() {},
            carregarDados: async () => atualizou
        });
        vm.runInContext(trecho("async function executarAcao(", "adicionarCampoDefinicaoClasse();"), contexto);
        await contexto.executarAcao("create", roupaValida);
        assert.match(mensagens.at(-1).texto, /Alteração salva na planilha/);
        assert.ok(mensagens.at(-1).texto.includes(aviso));
        assert.equal(mensagens.at(-1).erro, true);
        if (!atualizou) assert.match(mensagens.at(-1).texto, /não foi possível recarregar/);
    }
});

test("erro ao gravar preserva o formulário e não anuncia sucesso", async () => {
    let limpezas = 0;
    const mensagens = [];
    const contexto = vm.createContext({
        btSalvarRoupa: {},
        interfaceRoupa: { mostrarStatus: (texto, erro = false) => mensagens.push({ texto, erro }) },
        enviarAcaoAppsScript: async () => { throw new Error("Falha simulada de escrita."); },
        limparFormulario: () => limpezas++,
        carregarDados: async () => true
    });
    vm.runInContext(trecho("async function executarAcao(", "adicionarCampoDefinicaoClasse();"), contexto);
    await contexto.executarAcao("create", roupaValida);
    assert.equal(limpezas, 0);
    assert.equal(mensagens.at(-1).erro, true);
    assert.equal(mensagens.at(-1).texto, "Falha simulada de escrita.");
    assert.equal(contexto.btSalvarRoupa.disabled, false);
});
