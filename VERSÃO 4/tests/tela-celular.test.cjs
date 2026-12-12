const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const raiz = path.join(__dirname, "..", "public");
const estilo = fs.readFileSync(path.join(raiz, "scripts/scriptEstilo.js"), "utf8");
const api = fs.readFileSync(path.join(raiz, "scripts/api.js"), "utf8");
const conta = fs.readFileSync(path.join(raiz, "scripts/conta.js"), "utf8");
const codigoAplicacao = fs.readFileSync(path.join(raiz, "scripts/script.js"), "utf8");
const rede = fs.readFileSync(path.join(raiz, "scripts/rede.js"), "utf8");
const principal = codigoAplicacao + "\ninicializarAplicacao();";
const codigoPaginacao = principal.slice(principal.indexOf("function separarTextoParaPagina("), principal.indexOf("function criarNavegacaoCard("));

class Elemento {
    constructor(tag = "div") {
        this.tagName = tag.toUpperCase();
        this.children = [];
        this.parentElement = null;
        this.atributos = new Map();
        this.eventos = new Map();
        this.dataset = {};
        this.className = "";
        this.hidden = false;
        this.disabled = false;
        this.value = "";
        this.clientWidth = 600;
        this.clientHeight = 100;
        this.scrollLeft = 0;
        this._texto = "";
        this.style = {
            valores: new Map(),
            setProperty(nome, valor) { this.valores.set(nome, valor); },
            removeProperty(nome) { this.valores.delete(nome); }
        };
        this.classList = {
            contains: nome => this.className.split(" ").includes(nome),
            add: nome => { if (!this.classList.contains(nome)) this.className += ` ${nome}`; },
            remove: nome => { this.className = this.className.split(" ").filter(item => item !== nome).join(" "); },
            toggle: (nome, ativo) => { if (ativo) this.classList.add(nome); else this.classList.remove(nome); }
        };
    }
    set textContent(texto) { this._texto = String(texto); this.children = []; }
    get textContent() { return this._texto + this.children.map(filho => filho.textContent).join(""); }
    get firstElementChild() { return this.children.find(filho => filho.tagName !== "#TEXT"); }
    get lastChild() { return this.children.at(-1); }
    get scrollHeight() {
        if (this.tagName !== "SECTION") return this.clientHeight;
        const titulo = this.classList.contains("painel-card-minimo") ? 0 : 20;
        return Math.max(this.clientHeight, titulo + this.children.slice(1).reduce((altura, campo) =>
            altura + Math.max(1, Math.ceil(Array.from(campo.textContent).length / 38)) * 17 + 4, 0));
    }
    appendChild(filho) {
        filho.remove();
        filho.parentElement = this;
        this.children.push(filho);
        return filho;
    }
    append(...filhos) { filhos.forEach(filho => this.appendChild(filho)); }
    replaceChildren(...filhos) {
        this.children.forEach(filho => { filho.parentElement = null; });
        this.children = [];
        this._texto = "";
        this.append(...filhos);
    }
    remove() {
        if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(filho => filho !== this);
        this.parentElement = null;
    }
    setAttribute(nome, valor = "") {
        this.atributos.set(nome, valor);
        if (nome === "class") this.className = valor;
        if (nome === "hidden") this.hidden = true;
        if (nome === "disabled") this.disabled = true;
        if (nome === "required") this.required = true;
        if (nome.startsWith("data-")) this.dataset[nome.slice(5).replace(/-([a-z])/g, (_, letra) => letra.toUpperCase())] = valor;
    }
    getAttribute(nome) { return this.atributos.get(nome) ?? null; }
    removeAttribute(nome) {
        this.atributos.delete(nome);
        if (nome === "hidden") this.hidden = false;
    }
    corresponde(seletor) {
        if (seletor === ".etapa-formulario:not([hidden])") return this.classList.contains("etapa-formulario") && !this.hidden;
        if (seletor === "[data-id-campo]") return !!this.dataset.idCampo;
        if (seletor.startsWith("[data-id-campo=")) return this.dataset.idCampo === seletor.split('"')[1];
        if (seletor === "[hidden]") return this.hidden;
        if (seletor.startsWith(".")) return this.classList.contains(seletor.slice(1));
        if (seletor.startsWith("[")) return this.atributos.has(seletor.slice(1, -1));
        return this.tagName === seletor.toUpperCase();
    }
    querySelectorAll(seletor) {
        const opcoes = seletor.split(",").map(valor => valor.trim());
        return this.children.flatMap(filho => [
            ...(opcoes.some(opcao => filho.corresponde(opcao)) ? [filho] : []), ...filho.querySelectorAll(seletor)
        ]);
    }
    querySelector(seletor) { return this.querySelectorAll(seletor)[0] ?? null; }
    closest(seletor) {
        for (let atual = this; atual; atual = atual.parentElement) if (atual.corresponde(seletor)) return atual;
        return null;
    }
    addEventListener(tipo, callback) {
        if (!this.eventos.has(tipo)) this.eventos.set(tipo, new Set());
        this.eventos.get(tipo).add(callback);
    }
    removeEventListener(tipo, callback) { this.eventos.get(tipo)?.delete(callback); }
    disparar(tipo, dados = {}) { this.eventos.get(tipo)?.forEach(callback => callback({ target: this, ...dados })); }
    scrollTo(dados) { this.scrollLeft = dados.left; }
    scrollIntoView() { this.rolouPagina = true; }
    focus() { this.focado = true; }
    showModal() { this.open = true; }
    close() { this.open = false; this.disparar("close"); }
    reset() { this.querySelectorAll("input, select, textarea").forEach(controle => { controle.value = ""; }); }
    setCustomValidity(texto) { this.erro = texto; }
    checkValidity() { return this.disabled || (!this.erro && (!this.required || !!this.value)); }
    reportValidity() {
        if (this.tagName !== "FORM") return this.checkValidity();
        return this.querySelectorAll("input, select, textarea").every(controle => controle.checkValidity());
    }
    click() { this.disparar("click"); }
    cloneNode(profundo = false) {
        const copia = new Elemento(this.tagName);
        this.atributos.forEach((valor, nome) => copia.setAttribute(nome, valor));
        copia.className = this.className;
        copia._texto = this._texto;
        copia.clientHeight = this.clientHeight;
        if (profundo) this.children.forEach(filho => copia.appendChild(filho.cloneNode(true)));
        return copia;
    }
}

function criarUI(celular = true, pularInicio = false) {
    const documento = new Elemento("document"), ids = new Map(), pilha = [documento];
    const vazios = new Set(["img", "input", "link", "meta", "br", "hr", "source"]);
    const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
    for (const token of html.matchAll(/<![^>]*>|<\/?([a-zA-Z][\w:-]*)\b([^>]*)>/g)) {
        if (!token[1]) continue;
        if (token[0].startsWith("</")) { pilha.pop(); continue; }
        const no = new Elemento(token[1]);
        for (const atributo of token[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) no.setAttribute(atributo[1], atributo[2] ?? "");
        if (no.getAttribute("id")) ids.set(no.getAttribute("id"), no);
        pilha.at(-1).appendChild(no);
        if (!vazios.has(token[1]) && !token[0].endsWith("/>")) pilha.push(no);
    }
    documento.documentElement = documento.querySelector("html");
    documento.body = documento.querySelector("body");
    documento.head = documento.querySelector("head");
    documento.getElementById = id => ids.get(id);
    documento.createElement = tag => new Elemento(tag);
    documento.createTextNode = texto => { const no = new Elemento("#text"); no.textContent = texto; return no; };
    const quadros = new Map(), timers = new Map(), alertas = [];
    let numero = 0, noCelular = celular;
    const consulta = new Elemento();
    Object.defineProperty(consulta, "matches", { get: () => noCelular });
    const visual = Object.assign(new Elemento(), { height: 390, scale: 1, offsetTop: 0 });
    const janela = Object.assign(new Elemento(), {
        innerHeight: 390, visualViewport: visual,
        matchMedia: texto => texto.includes("max-width") ? consulta : { matches: texto.includes("pointer: fine") && !noCelular },
        requestAnimationFrame(callback) { quadros.set(++numero, callback); return numero; },
        cancelAnimationFrame: id => quadros.delete(id),
        setTimeout(callback) { timers.set(++numero, callback); return numero; },
        clearTimeout: id => timers.delete(id),
        alert: mensagem => alertas.push(mensagem)
    });
    const preferencias = pularInicio instanceof Map
        ? pularInicio
        : new Map(pularInicio ? [["acervo-pular-inicio", "true"]] : []);
    const localStorage = {
        getItem: chave => preferencias.get(chave) ?? null,
        setItem: (chave, valor) => preferencias.set(chave, String(valor))
    };
    const consultas = [];
    const contexto = vm.createContext({
        document: documento, window: janela, localStorage, console, URLSearchParams, AbortSignal,
        fetch: async url => {
            const acao = new URL(url, "http://localhost/").searchParams.get("action");
            if (acao === "list") return new Promise((resolve, reject) => {
                consultas.push({
                    responder: data => resolve({ ok: true, json: async () => ({ ok: true, data }) }),
                    falhar: () => reject(new Error("Falha simulada"))
                });
            });
            return { ok: true, json: async () => ({ ok: true, data: [], cores: [], tamanhos: [] }) };
        }
    });
    vm.runInContext(estilo, contexto);
    vm.runInContext(api, contexto);
    vm.runInContext(conta, contexto);
    const ui = vm.runInContext("interfaceRoupa", contexto);
    return {
        ui, ids, documento, visual, janela, contexto, alertas, preferencias, consultas,
        concluirQuadros() { const tarefas = [...quadros.values()]; quadros.clear(); tarefas.forEach(callback => callback()); },
        concluirAvisos() { const tarefas = [...timers.values()]; timers.clear(); tarefas.forEach(callback => callback()); },
        mudarModo(valor) { noCelular = valor; consulta.disparar("change"); this.concluirQuadros(); }
    };
}

test("a abertura normal mostra a tela inicial e só consulta os itens após escolher uma ação", () => {
    const app = criarUI(false);
    app.contexto.URL = URL;
    vm.runInContext(principal, app.contexto);
    assert.equal(app.documento.body.dataset.modo, "inicio");
    assert.equal(app.ids.get("secaoInicio").hidden, false);
    assert.equal(app.ids.get("secaoLista").hidden, true);
    assert.equal(app.documento.querySelector(".acoes-principais").hidden, true);
    assert.equal(app.consultas.length > 0, false);

    app.ids.get("btInicioAcervo").click();
    assert.equal(app.documento.body.dataset.modo, "lista");
    assert.equal(app.ids.get("secaoInicio").hidden, true);
    assert.equal(app.documento.querySelector(".acoes-principais").hidden, false);
    assert.equal(app.consultas.length > 0, true);
});

test("a preferência de teste pula a tela inicial e salva mudanças no controle ao lado da marca", () => {
    const app = criarUI(false, true);
    app.contexto.URL = URL;
    vm.runInContext(principal, app.contexto);
    assert.equal(app.ids.get("cbPularInicio").checked, true);
    assert.equal(app.documento.body.dataset.modo, "lista");
    assert.equal(app.consultas.length > 0, true);

    const normal = criarUI(false);
    normal.contexto.URL = URL;
    vm.runInContext(principal, normal.contexto);
    normal.ids.get("cbPularInicio").checked = true;
    normal.ids.get("cbPularInicio").disparar("change");
    assert.equal(normal.preferencias.get("acervo-pular-inicio"), "true");
    assert.equal(normal.documento.body.dataset.modo, "lista");

    normal.ids.get("cbPularInicio").checked = false;
    normal.ids.get("cbPularInicio").disparar("change");
    assert.equal(normal.preferencias.get("acervo-pular-inicio"), "false");
    const proximaAbertura = criarUI(false, normal.preferencias);
    proximaAbertura.contexto.URL = URL;
    vm.runInContext(principal, proximaAbertura.contexto);
    assert.equal(proximaAbertura.documento.body.dataset.modo, "inicio");
});

test("cadastro no celular mantém cada campo acessível por Continuar e Voltar", () => {
    const { ui, ids } = criarUI();
    ui.prepararNovoCadastro();
    ui.mostrarFormulario();
    assert.ok(ui.obterAreaValidacaoAtual().querySelector("input") === ids.get("inTipoRoupa"));
    assert.match(ids.get("indicadorEtapa").textContent, /Campo 1 de 3/);
    assert.equal(ui.avancarPaginaFormulario(), true);
    assert.ok(ui.obterAreaValidacaoAtual().querySelector("input") === ids.get("inCorRoupa"));
    assert.equal(ui.voltarPaginaFormulario(), true);
    assert.ok(ui.obterAreaValidacaoAtual().querySelector("input") === ids.get("inTipoRoupa"));
    assert.equal(ui.voltarPaginaFormulario(), false);
});

test("posse inclui os sete campos de empréstimo sem mostrar campos desabilitados", () => {
    const { ui, ids } = criarUI();
    ui.mostrarFormulario();
    ui.mostrarEtapa(2);
    assert.match(ids.get("indicadorEtapa").textContent, /Campo 1 de 1/);
    ids.get("camposResponsavelRoupa").hidden = false;
    ids.get("inDuracaoPosse").disabled = false;
    ui.atualizarPaginacaoFormulario();
    assert.match(ids.get("indicadorEtapa").textContent, /Campo 1 de 7/);
    for (let i = 0; i < 6; i++) assert.equal(ui.avancarPaginaFormulario(), true);
    assert.ok(ui.obterAreaValidacaoAtual().querySelector("input") === ids.get("inEnderecoPessoa"));
    assert.equal(ui.avancarPaginaFormulario(), false);
});

test("Salvar aparece após alcançar a descrição e foco em erro abre o campo correspondente", () => {
    const { ui, ids } = criarUI();
    ui.mostrarFormulario();
    ui.mostrarEtapa(3);
    assert.equal(ids.get("btSalvarRoupa").hidden, true);
    assert.equal(ui.avancarPaginaFormulario(), true);
    assert.equal(ids.get("btSalvarRoupa").hidden, false);
    assert.equal(ids.get("btProximaEtapa").hidden, true);
    ui.mostrarEtapa(1);
    ids.get("formRoupa").disparar("focusin", { target: ids.get("inTamanhoRoupa") });
    assert.match(ids.get("indicadorEtapa").textContent, /Campo 3 de 3/);
});

test("filtros e resultados alternam somente a apresentação da pesquisa", () => {
    const { ui, ids } = criarUI();
    ids.get("inCorBusca").value = "Azul";
    ui.mostrarPesquisa();
    assert.equal(ids.get("secaoPesquisa").dataset.visao, "filtros");
    ui.mostrarResultadosPesquisa();
    assert.equal(ids.get("secaoPesquisa").dataset.visao, "resultados");
    assert.equal(ids.get("btReverFiltros").hidden, false);
    ids.get("btReverFiltros").disparar("click");
    assert.equal(ids.get("secaoPesquisa").dataset.visao, "filtros");
    assert.equal(ids.get("inCorBusca").value, "Azul");
});

test("classes, lista e cadastro personalizados alternam sem ocultar as roupas", () => {
    const { ui, ids, documento } = criarUI();
    ui.mostrarClasses();
    assert.equal(ids.get("secaoClasses").hidden, false);
    assert.equal(ids.get("secaoListaClasse").hidden, true);
    assert.equal(ids.get("formRegistroClasse").hidden, true);

    ui.mostrarListaClasse();
    assert.equal(ids.get("secaoClasses").hidden, true);
    assert.equal(ids.get("secaoListaClasse").hidden, false);
    assert.equal(ids.get("formRegistroClasse").hidden, true);

    ui.mostrarFormularioClasse();
    assert.equal(ids.get("secaoListaClasse").hidden, true);
    assert.equal(ids.get("formRegistroClasse").hidden, false);
    assert.equal(ids.get("formRoupa").hidden, true);

    ui.mostrarLista();
    assert.equal(ids.get("secaoLista").hidden, false);
    assert.equal(ids.get("formRegistroClasse").hidden, true);
    assert.equal(documento.body.dataset.modo, "lista");
});

test("altura acompanha o teclado e limpa ajustes ao voltar para telas grandes", () => {
    const app = criarUI();
    const raiz = app.documento.documentElement;
    app.ids.get("inTipoRoupa").value = "Peça fictícia";
    app.documento.activeElement = app.ids.get("inTipoRoupa");
    app.visual.height = 180;
    app.visual.offsetTop = 6;
    app.visual.disparar("resize");
    app.concluirQuadros();
    assert.equal(raiz.style.valores.get("--altura-tela-celular"), "180px");
    assert.equal(raiz.style.valores.get("--deslocamento-tela-celular"), "6px");
    assert.equal(app.documento.body.classList.contains("teclado-celular"), true);
    assert.equal(app.ids.get("inTipoRoupa").value, "Peça fictícia");
    app.mudarModo(false);
    assert.equal(raiz.style.valores.size, 0);
    assert.equal(app.documento.body.classList.contains("teclado-celular"), false);
    assert.equal(app.documento.body.classList.contains("tela-baixa-celular"), false);
});

test("barras do navegador podem reduzir a altura sem serem confundidas com o teclado", () => {
    const app = criarUI();
    app.visual.height = 260;
    app.visual.disparar("resize");
    app.concluirQuadros();
    assert.equal(app.documento.body.classList.contains("tela-baixa-celular"), true);
    assert.equal(app.documento.body.classList.contains("teclado-celular"), false);
    assert.equal(app.documento.documentElement.style.valores.get("--altura-tela-celular"), "260px");
});

test("computador mantém etapas completas, foco e pesquisa com formulário disponível", () => {
    const { ui, ids, documento } = criarUI(false);
    ui.mostrarFormulario();
    ui.mostrarEtapa(3);
    assert.equal(ui.obterAreaValidacaoAtual(), null);
    assert.equal(ui.avancarPaginaFormulario(), false);
    assert.equal(ids.get("btSalvarRoupa").hidden, false);
    assert.equal(ids.get("indicadorEtapa").textContent, "Etapa 3 de 3");
    ui.focarTipo();
    assert.equal(ids.get("formRoupa").rolouPagina, true);
    assert.equal(ids.get("inTipoRoupa").focado, true);
    ui.mostrarResultadosPesquisa();
    assert.equal(ids.get("btReverFiltros").hidden, true);
    assert.equal(documento.documentElement.style.valores.size, 0);
});

test("mensagens rotineiras ficam acessíveis sem faixa visual e erros são apresentados uma única vez", () => {
    const app = criarUI();
    const { ui, ids, alertas } = app;
    ui.mostrarStatus("3 roupas carregadas.");
    app.concluirAvisos();
    assert.equal(alertas.length, 0);
    const mensagem = "Mensagem fictícia extensa. ".repeat(20);
    ui.mostrarStatus("Falha intermediária na consulta.", true);
    ui.mostrarStatus(mensagem, true);
    app.concluirAvisos();
    assert.equal(ids.get("textoStatusAplicacao").textContent, mensagem);
    assert.deepEqual(alertas, [mensagem]);
    assert.equal(ids.get("statusAplicacao").classList.contains("visualmente-oculto"), true);
    assert.equal(ids.has("btLerStatus"), false);
    assert.equal(ids.has("dialogoMensagem"), false);
});

test("divisão de texto preserva espaços, quebras de linha e caracteres Unicode", () => {
    const contexto = vm.createContext({});
    vm.runInContext(codigoPaginacao, contexto);
    const original = "Observação 😀 com acentos.\n".repeat(30);
    let restante = original, remontado = "", paginas = 0;
    while (restante) {
        const divisao = contexto.separarTextoParaPagina(restante, parte => Array.from(parte).length <= 53);
        assert.ok(divisao.parte.length > 0);
        assert.ok(Array.from(divisao.parte).length <= 53);
        remontado += divisao.parte;
        restante = divisao.restante;
        paginas++;
    }
    assert.equal(remontado, original);
    assert.ok(paginas > 1);
});

test("paginação de painéis mantém todo o texto e cada página dentro da altura medida", () => {
    const grupo = new Elemento("section");
    grupo.className = "grupo-informacoes-card painel-card";
    grupo.setAttribute("class", grupo.className);
    const titulo = new Elemento("h4"); titulo.textContent = "Peça"; grupo.appendChild(titulo);
    const valores = ["Camisa fictícia", "M", "Azul", "Descrição com detalhes 😀. ".repeat(45)];
    for (const [indice, valor] of valores.entries()) {
        const campo = new Elemento("p"), rotulo = new Elemento("strong"), texto = new Elemento("#text");
        rotulo.textContent = `Campo ${indice}: `; texto.textContent = valor;
        campo.append(rotulo, texto); grupo.appendChild(campo);
    }
    const trilho = new Elemento(); trilho.appendChild(grupo);
    const contexto = vm.createContext({ document: { createTextNode: valor => {
        const no = new Elemento("#text"); no.textContent = valor; return no;
    } } });
    vm.runInContext(codigoPaginacao, contexto);
    const resultado = contexto.paginarPaineisCelular(trilho, [grupo], ["Peça"]);
    assert.ok(resultado.paginas.length > 1);
    const remontados = new Map();
    resultado.paginas.forEach(pagina => {
        assert.ok(pagina.scrollHeight <= pagina.clientHeight + 1);
        pagina.children.slice(1).forEach(campo => {
            const rotulo = campo.firstElementChild.textContent;
            remontados.set(rotulo, (remontados.get(rotulo) || "") + campo.lastChild.textContent);
        });
    });
    valores.forEach((valor, indice) => assert.equal(remontados.get(`Campo ${indice}: `), valor));
    assert.equal(grupo.children.at(-1).lastChild.textContent, valores.at(-1));
});

test("inicialização completa carrega registro simulado e restaura o card original no computador", async () => {
    const app = criarUI(true, true);
    const opcoes = JSON.parse(fs.readFileSync(path.join(raiz, "dados/opcoes-roupa.json"), "utf8"));
    app.contexto.URL = URL;
    vm.runInContext(principal, app.contexto);
    assert.equal(app.consultas.length, 1);
    const descricao = "Descrição fictícia extensa 😀. ".repeat(35).trim();
    app.consultas[0].responder([{ id: "FICTICIO", tipo: "Camisa fictícia", tamanho: "M", cor: "Azul", descricao, tipoPosse: "Disponível" }]);
    assert.equal(await vm.runInContext("carregarDados()", app.contexto), true);
    const card = app.ids.get("outLista").children[0];
    const paineis = card.children[1].children[1];
    assert.ok(paineis.children.length > 1);
    assert.match(app.ids.get("textoStatusAplicacao").textContent, /1 roupa/);
    app.mudarModo(false);
    assert.equal(paineis.children.length, 1);
    assert.equal(paineis.children[0].children.at(-1).lastChild.textContent, descricao);
});

async function iniciarAcervoSimulado(registros) {
    const app = criarUI(false, true);
    app.contexto.URL = URL;
    vm.runInContext(principal, app.contexto);
    app.consultas[0].responder(registros);
    await vm.runInContext("carregarDados()", app.contexto);
    return app;
}

const acervoFicticio = [
    { id: "001", tipo: "Camisa", cor: "Azul", tamanho: "M", tipoPosse: "Disponível" },
    { id: "002", tipo: "Saia", cor: "Azul", tamanho: "P", tipoPosse: "Empréstimo para evento único", responsavel: "Pessoa Fictícia" },
    { id: "003", tipo: "Vestido", cor: "Verde", tamanho: "G", tipoPosse: "Empréstimo para temporada", responsavel: "pessoa ficticia" },
    { id: "004", tipo: "Chapéu", cor: "Marrom", tamanho: "Único", tipoPosse: "Não informado" }
];

test("resumo usa o acervo completo e não confunde posse desconhecida com empréstimo", async () => {
    const app = await iniciarAcervoSimulado(acervoFicticio);
    assert.equal(app.ids.get("totalPecas").textContent, "4");
    assert.equal(app.ids.get("totalDisponiveis").textContent, "1");
    assert.equal(app.ids.get("totalEmprestadas").textContent, "2");
    assert.equal(app.ids.get("totalResponsaveis").textContent, "1");
    assert.equal(app.ids.get("contadorRegistros").textContent, "4 de 4");
    assert.equal(app.ids.get("situacaoDados").textContent, "Acervo atualizado");
    app.ids.get("slSituacaoLista").value = "emprestimo";
    app.ids.get("slSituacaoLista").disparar("change");
    assert.equal(app.ids.get("outLista").children.length, 2);
    assert.equal(app.ids.get("contadorRegistros").textContent, "2 de 4");
    assert.equal(app.ids.get("totalPecas").textContent, "4");
});

test("busca rápida combina texto e situação, preserva IDs e permite limpar os filtros", async () => {
    const app = await iniciarAcervoSimulado(acervoFicticio);
    const busca = app.ids.get("inBuscaRapida"), situacao = app.ids.get("slSituacaoLista");
    busca.value = "AZUL";
    busca.disparar("input");
    assert.equal(app.ids.get("outLista").children.length, 2);
    situacao.value = "disponivel";
    situacao.disparar("change");
    assert.equal(app.ids.get("contadorRegistros").textContent, "1 de 4");
    assert.match(app.ids.get("outLista").textContent, /Camisa/);
    busca.value = "002";
    busca.disparar("input");
    assert.match(app.ids.get("outLista").textContent, /Nenhuma peça corresponde aos filtros/);
    situacao.value = "todas";
    situacao.disparar("change");
    assert.match(app.ids.get("outLista").textContent, /Saia/);
    busca.value = "chapeu";
    busca.disparar("input");
    assert.match(app.ids.get("outLista").textContent, /Chapéu/);
    busca.value = "";
    busca.disparar("input");
    assert.equal(app.ids.get("contadorRegistros").textContent, "4 de 4");
    assert.equal(vm.runInContext("roupas.length", app.contexto), 4);
});

test("buscas repetidas reutilizam texto normalizado e não recalculam o resumo do acervo", async () => {
    const app = await iniciarAcervoSimulado(acervoFicticio);
    const normalizarOriginal = app.contexto.normalizarCabecalho;
    let chamadas = 0;
    app.contexto.normalizarCabecalho = valor => {
        chamadas++;
        return normalizarOriginal(valor);
    };

    const busca = app.ids.get("inBuscaRapida");
    busca.value = "sem correspondencia";
    busca.disparar("input");
    assert.equal(chamadas, 1);
    assert.equal(app.ids.get("totalPecas").textContent, "4");

    chamadas = 0;
    busca.value = "outro termo";
    busca.disparar("input");
    assert.equal(chamadas, 1);
});

test("falha de atualização mantém os totais anteriores e diferencia acervo vazio de falha de leitura", async () => {
    const app = await iniciarAcervoSimulado(acervoFicticio);
    const recarga = vm.runInContext("carregarDados(true)", app.contexto);
    app.consultas.at(-1).falhar();
    assert.equal(await recarga, false);
    assert.equal(app.ids.get("totalPecas").textContent, "4");
    assert.equal(app.ids.get("outLista").children.length, 4);
    assert.match(app.ids.get("situacaoDados").textContent, /Dados anteriores/);
    const vazio = await iniciarAcervoSimulado([]);
    assert.equal(vazio.ids.get("totalPecas").textContent, "0");
    const falha = vm.runInContext("carregarDados(true)", vazio.contexto);
    vazio.consultas.at(-1).falhar();
    assert.equal(await falha, false);
    assert.equal(vazio.ids.get("totalPecas").textContent, "—");
    assert.equal(vazio.ids.get("situacaoDados").textContent, "Acervo não carregado");
    assert.match(vazio.ids.get("outLista").textContent, /A lista não foi carregada/);
});

test("resumo aparece apenas nas consultas de roupas e o contexto acompanha a navegação", () => {
    const { ui, ids, documento } = criarUI(false);
    ui.mostrarLista();
    assert.equal(ids.get("resumoAcervo").hidden, false);
    ui.mostrarFormulario();
    assert.equal(ids.get("resumoAcervo").hidden, true);
    assert.equal(ids.get("localPagina").textContent, "Novo cadastro");
    ui.mostrarPesquisa();
    assert.equal(ids.get("resumoAcervo").hidden, false);
    documento.body.dataset.classe = "classe-ficticia";
    ui.mostrarListaClasse();
    assert.equal(ids.get("resumoAcervo").hidden, true);
});

function criarAplicacaoLocal(responder) {
    const app = criarUI(false);
    app.contexto.fetch = async (url, opcoes = {}) => {
        if (url.endsWith(".json")) return { ok: true, json: async () => ({ cores: [], tamanhos: [] }) };
        assert.equal(opcoes.headers["X-Acervo"], "4");
        const dados = opcoes.body ? JSON.parse(opcoes.body) : Object.fromEntries(new URL(url, "http://localhost").searchParams);
        const retorno = responder(dados);
        const status = retorno?.status || 200;
        return { status, ok: status === 200, json: async () => ({ ok: status === 200, data: retorno }) };
    };
    vm.runInContext(principal, app.contexto);
    return app;
}

test("formulário envia os dados do empréstimo pela API e conserva a imagem ao editar", async () => {
    const registros = [];
    const envios = [];
    const imagem = "api.php?foto=" + "a".repeat(32);
    const app = criarAplicacaoLocal(dados => {
        if (dados.action === "classes") return [];
        if (dados.action === "list") return registros;
        envios.push(dados);
        registros[0] = { ...dados.payload, id: "51", revisao: 8, imagens: imagem };
        return { id: "51" };
    });
    const campo = id => app.ids.get(id);
    campo("btInicioCadastro").click();
    campo("inTipoRoupa").value = "Sapatilha";
    campo("inCorRoupa").value = "Cinza";
    campo("inTamanhoRoupa").value = "38";
    campo("btProximaEtapa").click();
    campo("slTipoPosse").value = "Empréstimo para temporada";
    campo("slTipoPosse").disparar("change");
    campo("inResponsavel").value = "Pessoa fictícia";
    campo("inTelefonePessoa").value = "00999999999";
    campo("inTelefonePessoa").disparar("input");
    campo("btProximaEtapa").click();
    campo("inDescricaoRoupa").value = "Teste";
    await app.contexto.salvarRoupa({ preventDefault() {} });
    assert.equal(envios[0].action, "create");
    assert.equal(envios[0].payload.telefone, "(00) 99999-9999");
    assert.match(campo("outLista").textContent, /Sapatilha/);
    app.contexto.iniciarEdicao(registros[0]);
    assert.equal(campo("previaImagem").src, imagem);
    campo("slTipoPosse").value = "Disponível";
    campo("slTipoPosse").disparar("change");
    await app.contexto.salvarRoupa({ preventDefault() {} });
    assert.equal(envios[1].action, "update");
    assert.equal(envios[1].id, "51");
    assert.equal(envios[1].payload.revisao, 8);
    assert.equal(envios[1].payload.imagens, imagem);
    assert.equal(envios[1].payload.responsavel, "");
    assert.equal(campo("totalDisponiveis").textContent, "1");
});

test("troca de classe, totais, cadastro de objeto e filtro de situação", async () => {
    const classe = {
        nome: "Acessórios", id: "2", campos: [{ id: "campo_1", tipo: "texto", rotulo: "Nome", obrigatorio: true }],
        registros: 1, total: 3, disponiveis: 3, emprestados: 0, vendidos: 0
    };
    const registros = [];
    const app = criarAplicacaoLocal(dados => {
        if (dados.action === "inventory") return [classe, { id: "roupas", nome: "Roupas", campos: [],
            registros: 2, total: 2, disponiveis: 1, emprestados: 1, vendidos: 0 }];
        if (dados.action === "classes") return [classe];
        if (dados.action === "items") return registros;
        if (dados.action === "createItem") registros.push({ id: "1", ...dados.payload });
        return { id: "1" };
    });
    await app.contexto.carregarClasses(true, true);
    assert.match(app.ids.get("resumoEstoque").textContent, /5 unidades · 4 disponíveis · 1 emprestada/);
    app.contexto.selecionarClasse("2");
    app.ids.get("btAdicionarRegistroClasse").click();
    assert.match(app.ids.get("tituloRegistroClasse").textContent, /^Novo registro/);
    app.ids.get("camposRegistroClasse").querySelector("input").value = "Sapato";
    app.ids.get("inQuantidadeClasse").value = "3";
    app.ids.get("slSituacaoClasse").value = "vendido";
    await app.contexto.salvarRegistroClasse({ preventDefault() {} });
    assert.equal(registros[0].classId, "2");
    assert.equal(registros[0].quantidade, 3);
    assert.match(app.ids.get("outListaClasse").textContent, /Sapato.*Vendido/);
    app.ids.get("inBuscaClasse").value = "emprestado";
    app.ids.get("inBuscaClasse").disparar("input");
    assert.match(app.ids.get("outListaClasse").textContent, /Nenhum registro corresponde/);
});

test("uma sessão obrigatória abre o formulário de entrada sem permitir seu fechamento", async () => {
    const app = criarAplicacaoLocal(() => ({ status: 401 }));
    await app.contexto.carregarClasses();
    const conta = app.ids.get("conta");
    assert.equal(conta.open, true);
    assert.equal(app.ids.get("fecharConta").hidden, true);
    assert.equal(app.ids.get("grupoFuncao").hidden, true);
    assert.equal(app.ids.get("salvarConta").textContent, "Entrar");
    let impediu = false;
    conta.disparar("cancel", { preventDefault() { impediu = true; } });
    assert.equal(impediu, true);
});

function iniciarRede(app, sessao) {
    let ciclo;
    app.janela.setInterval = (funcao, tempo) => {
        assert.equal(tempo, 5000);
        ciclo = funcao;
    };
    const fetchOriginal = app.contexto.fetch;
    app.contexto.fetch = async url => url.includes("action=session")
        ? { ok: true, json: async () => ({ ok: true, data: sessao }) }
        : fetchOriginal(url);
    vm.runInContext(codigoAplicacao, app.contexto);
    vm.runInContext(rede, app.contexto);
    return () => ciclo();
}

test("atualização a cada 5 segundos preserva edição, evita sobreposição e retoma ao voltar", async () => {
    const app = criarUI(false, true);
    const sessao = { usuario: { id: 7, papel: "operador" }, revisao: 10 };
    const ciclo = iniciarRede(app, sessao);
    const aguardar = () => new Promise(resolve => setImmediate(resolve));
    await aguardar();
    assert.equal(app.documento.body.dataset.papel, "operador");
    const registro = { id: "1", revisao: 1, tipo: "Saia", cor: "Azul", tipoPosse: "Disponível" };
    app.consultas[0].responder([registro]);
    await aguardar();
    await ciclo();
    assert.equal(app.consultas.length, 1);
    vm.runInContext("iniciarEdicao(roupas[0])", app.contexto);
    app.ids.get("inTipoRoupa").value = "Minha edição";
    sessao.revisao++;
    await ciclo();
    assert.equal(app.ids.get("inTipoRoupa").value, "Minha edição");
    assert.equal(vm.runInContext("roupaEmEdicao.revisao", app.contexto), 1);
    assert.equal(app.consultas.length, 1);
    app.ids.get("btCancelarEdicao").click();
    app.documento.hidden = true;
    await ciclo();
    assert.equal(app.consultas.length, 1);
    app.documento.hidden = false;
    const atualizando = ciclo();
    await aguardar();
    await ciclo();
    assert.equal(app.consultas.length, 2);
    app.consultas[1].responder([{ ...registro, revisao: 2, tipo: "Outro nome" }]);
    await atualizando;
    assert.equal(vm.runInContext("roupas[0].tipo", app.contexto), "Outro nome");
    await ciclo();
    assert.equal(app.consultas.length, 2);
});

test("primeira conta só pode ser configurada no computador servidor", async () => {
    for (const local of [false, true]) {
        const app = criarUI(false, true);
        iniciarRede(app, { configurar: true, local });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(!!app.ids.get("conta").open, local);
        assert.equal(app.consultas.length, 0);
        if (local) assert.equal(app.ids.get("cancelarConta").hidden, true);
        else assert.match(app.ids.get("avisoRede").textContent, /servidor/);
    }
});

test("conflito na gravação mantém os campos da roupa para conferir antes de reabrir", async () => {
    const app = criarAplicacaoLocal(dados => dados.action === "update" ? { status: 409 } : []);
    app.contexto.iniciarEdicao({ id: "2", revisao: 1, tipo: "Blusa", tipoPosse: "Disponível",
        cor: "Preta", tamanho: "M", descricao: "Original" });
    app.ids.get("inDescricaoRoupa").value = "Texto ainda não salvo";
    await app.contexto.salvarRoupa({ preventDefault() {} });
    app.concluirAvisos();
    assert.equal(app.alertas.length, 1);
    assert.equal(app.documento.body.dataset.modo, "edicao");
    assert.equal(app.ids.get("inDescricaoRoupa").value, "Texto ainda não salvo");
    assert.equal(app.ids.get("btSalvarRoupa").disabled, false);
});
