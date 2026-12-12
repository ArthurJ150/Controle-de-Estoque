const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const fonte = fs.readFileSync(path.join(__dirname, "../public/scripts/script.js"), "utf8");
const css = fs.readFileSync(path.join(__dirname, "../public/css/style.css"), "utf8");
const inicio = fonte.indexOf("function configurarCarrosselLista(");
const codigo = fonte.slice(inicio, fonte.indexOf("function obterDadosImagem(", inicio));

function criarLista(opcoes = {}) {
    const tela = { largura: 844, altura: 390, toque: true, ...opcoes.tela };
    const timers = new Map(), eventosJanela = new Map(), eventosMedia = new Set(), observadores = [];
    let numeroTimer = 0;
    let consultaUtilizada;
    const celular = () => tela.largura <= 1100 && tela.altura <= 600 && tela.largura > tela.altura && tela.toque;

    class Elemento {
        constructor(classe = "") {
            this.className = classe;
            this.classList = { contains: nome => this.className.split(" ").includes(nome) };
            this.atributos = new Map();
            this.eventos = new Map();
            this.children = [];
            this.textContent = "";
            this.scrollLeft = 0;
            this.clientWidth = 760;
            this.rolagens = [];
        }
        getAttribute(nome) { return this.atributos.get(nome) ?? null; }
        setAttribute(nome, valor) { this.atributos.set(nome, valor); }
        removeAttribute(nome) { this.atributos.delete(nome); }
        addEventListener(tipo, callback) {
            if (!this.eventos.has(tipo)) this.eventos.set(tipo, new Set());
            this.eventos.get(tipo).add(callback);
        }
        removeEventListener(tipo, callback) { this.eventos.get(tipo)?.delete(callback); }
        disparar(tipo, detalhes = {}) {
            if (tipo === "click" && this.disabled) return;
            const evento = { target: this, preventDefault() { this.impedido = true; }, ...detalhes };
            this.eventos.get(tipo)?.forEach(callback => callback(evento));
            return evento;
        }
        getBoundingClientRect() { return { left: 20, width: this.clientWidth }; }
        scrollTo(dados) {
            this.rolagens.push(dados);
            this.scrollLeft = dados.left;
            this.disparar("scroll");
        }
    }

    const trilho = new Elemento();
    trilho.setAttribute("aria-live", "polite");
    const controles = new Elemento(), anterior = new Elemento(), proximo = new Elemento();
    const indicador = new Elemento(), ajuda = new Elemento();
    const parametros = { trilho, controles, anterior, proximo, indicador, ajuda, nome: "Lista de teste" };

    function preencher(quantidade) {
        trilho.children = Array.from({ length: quantidade }, (_, indice) => {
            const card = new Elemento("roupa-item");
            card.nome = `Peça fictícia ${indice + 1}`;
            card.painelInterno = { inert: true, pagina: 2 };
            card.acaoEditar = () => card.nome;
            card.getBoundingClientRect = () => ({
                left: 20 + 28 + indice * (trilho.clientWidth - 42) - trilho.scrollLeft,
                width: trilho.clientWidth - 56
            });
            return card;
        });
    }
    preencher(opcoes.quantidade ?? 3);
    const consulta = {
        get matches() { return celular(); },
        addEventListener: (tipo, callback) => eventosMedia.add(callback),
        removeEventListener: (tipo, callback) => eventosMedia.delete(callback)
    };
    const contexto = vm.createContext({
        window: {
            matchMedia(texto) {
                if (texto.includes("prefers-reduced-motion")) return { matches: !!opcoes.reduzirMovimento };
                consultaUtilizada = texto;
                return consulta;
            },
            setTimeout(callback) { timers.set(++numeroTimer, callback); return numeroTimer; },
            clearTimeout: id => timers.delete(id),
            addEventListener: (tipo, callback) => eventosJanela.set(callback, tipo),
            removeEventListener: (tipo, callback) => eventosJanela.delete(callback)
        },
        ...(opcoes.semObservador ? {} : { ResizeObserver: class {
            constructor(callback) { this.callback = callback; observadores.push(this); }
            observe(alvo) { this.alvo = alvo; }
            disconnect() { this.desconectado = true; }
            redimensionar(largura) { this.alvo.clientWidth = largura; this.callback(); }
        } })
    });
    vm.runInContext(codigo, contexto);
    const encerrar = contexto.configurarCarrosselLista(parametros);
    return {
        trilho, controles, anterior, proximo, indicador, ajuda, observadores, eventosMedia, eventosJanela, timers, encerrar,
        get consulta() { return consultaUtilizada; },
        get passo() { return trilho.clientWidth - 42; },
        concluirRolagem() { const callbacks = [...timers.values()]; timers.clear(); callbacks.forEach(callback => callback()); },
        mudarTela(nova) { Object.assign(tela, nova); eventosMedia.forEach(callback => callback()); },
        atualizar(quantidade) { preencher(quantidade); trilho.atualizarCarrosselLista(); }
    };
}

test("computadores, tablets grandes e telas verticais preservam a lista sem carrossel", () => {
    for (const tela of [
        { largura: 1920, altura: 1080, toque: false },
        { largura: 1366, altura: 1024, toque: true },
        { largura: 1024, altura: 768, toque: true },
        { largura: 844, altura: 390, toque: false },
        { largura: 390, altura: 844, toque: true }
    ]) {
        const ui = criarLista({ tela });
        assert.equal(ui.controles.hidden, true);
        assert.equal(ui.ajuda.hidden, true);
        assert.equal(ui.trilho.getAttribute("role"), null);
        assert.equal(ui.trilho.getAttribute("tabindex"), null);
        assert.equal(ui.trilho.rolagens.length, 0);
        assert.ok(ui.trilho.children.every(card => !card.inert && card.getAttribute("aria-hidden") === null));
    }
});

test("carrossel móvel usa o mesmo limite do CSS sem clonar ou alterar o conteúdo dos cards", () => {
    const ui = criarLista();
    assert.ok(css.includes(`@media ${ui.consulta} {`));
    assert.equal(ui.controles.hidden, false);
    assert.equal(ui.ajuda.hidden, false);
    assert.equal(ui.indicador.textContent, "Roupa 1 de 3");
    assert.equal(ui.trilho.children.length, 3);
    assert.equal(ui.trilho.getAttribute("aria-roledescription"), "carrossel");
    assert.equal(ui.trilho.getAttribute("aria-live"), "polite");
    assert.equal(ui.trilho.children[0].className, "roupa-item");
    assert.equal(ui.trilho.children[0].painelInterno.pagina, 2);
});

test("setas centralizam o card seguinte e anterior e respeitam as extremidades", () => {
    const ui = criarLista(), originais = [...ui.trilho.children];
    assert.equal(ui.anterior.disabled, true);
    ui.proximo.disparar("click");
    assert.equal(ui.trilho.scrollLeft, ui.passo);
    assert.equal(ui.indicador.textContent, "Roupa 2 de 3");
    ui.proximo.disparar("click");
    ui.proximo.disparar("click");
    assert.equal(ui.trilho.scrollLeft, ui.passo * 2);
    assert.equal(ui.proximo.disabled, true);
    ui.anterior.disparar("click");
    assert.equal(ui.indicador.textContent, "Roupa 2 de 3");
    assert.deepEqual(ui.trilho.children, originais);
    assert.equal(originais[1].acaoEditar(), "Peça fictícia 2");
});

test("rolagem nativa atualiza o card ativo sem mudar os painéis internos", () => {
    const ui = criarLista();
    const interno = ui.trilho.children[2].painelInterno;
    ui.trilho.scrollLeft = ui.passo * 2;
    ui.trilho.disparar("scroll");
    ui.concluirRolagem();
    assert.equal(ui.indicador.textContent, "Roupa 3 de 3");
    assert.equal(ui.trilho.children[0].inert, true);
    assert.equal(ui.trilho.children[2].inert, false);
    assert.equal(interno.inert, true);
    assert.equal(interno.pagina, 2);
});

test("teclado da lista não captura teclas usadas dentro dos cards", () => {
    const ui = criarLista();
    assert.equal(ui.trilho.disparar("keydown", { key: "ArrowRight", target: ui.trilho.children[0] }).impedido, undefined);
    assert.equal(ui.indicador.textContent, "Roupa 1 de 3");
    assert.equal(ui.trilho.disparar("keydown", { key: "ArrowRight" }).impedido, true);
    assert.equal(ui.indicador.textContent, "Roupa 2 de 3");
    ui.trilho.disparar("keydown", { key: "End" });
    assert.equal(ui.indicador.textContent, "Roupa 3 de 3");
    assert.equal(ui.trilho.disparar("keydown", { key: "Home", ctrlKey: true }).impedido, undefined);
    ui.trilho.disparar("keydown", { key: "Home" });
    assert.equal(ui.indicador.textContent, "Roupa 1 de 3");
});

test("redimensionar ou reabrir a lista mantém o card selecionado centralizado", () => {
    const ui = criarLista();
    ui.proximo.disparar("click");
    ui.observadores[0].redimensionar(680);
    assert.equal(ui.trilho.scrollLeft, ui.passo);
    ui.observadores[0].redimensionar(0);
    ui.trilho.scrollLeft = 0;
    ui.observadores[0].redimensionar(680);
    ui.trilho.atualizarCarrosselLista();
    ui.concluirRolagem();
    assert.equal(ui.trilho.scrollLeft, ui.passo);
    assert.equal(ui.indicador.textContent, "Roupa 2 de 3");
});

test("sair do modo celular restaura os atributos e mantém cada painel interno intacto", () => {
    const ui = criarLista();
    ui.proximo.disparar("click");
    ui.mudarTela({ largura: 1280, altura: 800 });
    assert.equal(ui.controles.hidden, true);
    assert.equal(ui.trilho.scrollLeft, 0);
    assert.equal(ui.trilho.getAttribute("tabindex"), null);
    assert.equal(ui.trilho.getAttribute("aria-roledescription"), null);
    ui.trilho.children.forEach(card => {
        assert.equal(card.inert, false);
        assert.equal(card.getAttribute("aria-hidden"), null);
        assert.equal(card.painelInterno.inert, true);
    });
    ui.mudarTela({ largura: 932, altura: 430 });
    assert.equal(ui.indicador.textContent, "Roupa 2 de 3");
    assert.equal(ui.trilho.scrollLeft, ui.passo);
});

test("novos resultados reiniciam o carrossel e listas vazias ou unitárias ocultam os controles", () => {
    const ui = criarLista();
    ui.proximo.disparar("click");
    ui.atualizar(4);
    assert.equal(ui.indicador.textContent, "Roupa 1 de 4");
    assert.equal(ui.trilho.scrollLeft, 0);
    ui.atualizar(1);
    assert.equal(ui.controles.hidden, true);
    assert.equal(ui.ajuda.hidden, true);
    assert.equal(ui.trilho.children[0].inert, false);
    ui.atualizar(0);
    assert.equal(ui.controles.hidden, true);
    assert.equal(ui.indicador.textContent, "");
});

test("movimento reduzido e limpeza de recursos funcionam com e sem ResizeObserver", () => {
    for (const semObservador of [false, true]) {
        const ui = criarLista({ reduzirMovimento: true, semObservador });
        ui.proximo.disparar("click");
        assert.equal(ui.trilho.rolagens.at(-1).behavior, "instant");
        assert.ok(ui.timers.size > 0);
        ui.encerrar();
        assert.equal(ui.timers.size, 0);
        assert.equal(ui.eventosMedia.size, 0);
        assert.equal(ui.eventosJanela.size, 0);
        assert.equal(ui.controles.hidden, true);
        assert.equal(ui.trilho.atualizarCarrosselLista, undefined);
        assert.equal(ui.trilho.getAttribute("role"), null);
        assert.equal(ui.trilho.eventos.get("scroll").size, 0);
        if (!semObservador) assert.equal(ui.observadores[0].desconectado, true);
    }
});
