const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const fonte = fs.readFileSync(path.join(__dirname, "../scripts/script.js"), "utf8");
const trecho = (inicio, fim) => fonte.slice(fonte.indexOf(inicio), fonte.indexOf(fim, fonte.indexOf(inicio)));
const roupa = {
    id: "ID-FICTICIO", tipo: "Camisa <fictícia>", tamanho: "M", cor: "Azul",
    descricao: "Observação longa\n".repeat(50), tipoPosse: "Empréstimo para temporada",
    duracaoPosse: "Até o evento", responsavel: "Pessoa fictícia", cpf: "CPF-FICTICIO",
    telefone: "TELEFONE-FICTICIO", email: "pessoa@example.test", endereco: "Endereço fictício"
};

function criarInterface(opcoes = {}) {
    const timers = new Map();
    const observadores = [];
    const ouvintesJanela = new Map();
    const editadas = [], excluidas = [];
    let numeroTimer = 0;

    class Elemento {
        constructor(tag) {
            this.tagName = tag;
            this.children = [];
            this.atributos = {};
            this.eventos = new Map();
            this.clientWidth = 480;
            this.scrollLeft = 0;
            this.rolagens = [];
            this._texto = "";
            this.className = "";
            this.classList = { add: nome => {
                if (!this.className.split(" ").includes(nome)) this.className += ` ${nome}`;
            } };
        }
        set textContent(texto) { this._texto = String(texto); this.children = []; }
        get textContent() { return this._texto + this.children.map(filho => filho.textContent).join(""); }
        appendChild(filho) { this.children.push(filho); return filho; }
        append(...filhos) { filhos.forEach(filho => this.appendChild(filho)); }
        replaceChildren(...filhos) { this.children = []; this._texto = ""; this.append(...filhos); }
        setAttribute(nome, valor) { this.atributos[nome] = valor; }
        addEventListener(tipo, callback) { this.eventos.set(tipo, callback); }
        disparar(tipo, dados = {}) {
            if (tipo === "click" && this.disabled) return;
            const evento = { target: this, preventDefault() { this.impedido = true; }, ...dados };
            this.eventos.get(tipo)?.(evento);
            return evento;
        }
        focus() { this.focado = true; }
        scrollTo(opcoesRolagem) {
            this.rolagens.push(opcoesRolagem);
            if (!opcoes.rolagemGradual || opcoesRolagem.behavior === "instant") this.scrollLeft = opcoesRolagem.left;
            this.disparar("scroll");
        }
    }

    const contexto = vm.createContext({
        API_CONFIGURADA: true,
        indiceBuscaRoupas: new WeakMap(),
        iniciarEdicao: registro => editadas.push(registro),
        excluirRoupa: registro => excluidas.push(registro),
        adicionarImagemCard: destino => destino.appendChild(new Elemento("img")),
        document: {
            createElement: tag => new Elemento(tag),
            createTextNode: texto => ({ textContent: texto })
        },
        window: {
            setTimeout(callback) { timers.set(++numeroTimer, callback); return numeroTimer; },
            clearTimeout: id => timers.delete(id),
            addEventListener: (tipo, callback) => ouvintesJanela.set(callback, tipo),
            removeEventListener: (tipo, callback) => ouvintesJanela.delete(callback),
            matchMedia: consulta => ({ matches: consulta.includes("prefers-reduced-motion") ? !!opcoes.reduzirMovimento : false })
        },
        ...(opcoes.semObservador ? {} : { ResizeObserver: class {
            constructor(callback) { this.callback = callback; observadores.push(this); }
            observe(alvo) { this.alvo = alvo; }
            disconnect() { this.desconectado = true; }
            redimensionar(largura) { this.alvo.clientWidth = largura; this.callback(); }
        } })
    });
    vm.runInContext(
        trecho("function normalizarCabecalho(", "async function carregarDados(") +
        trecho("let sequenciaCarrosseisCards", "function obterDadosImagem(") +
        trecho("function adicionarTextoCard(", "function iniciarEdicao("), contexto
    );
    const destino = new Elemento("div");
    return {
        destino, timers, observadores, ouvintesJanela, editadas, excluidas,
        renderizar: registros => contexto.renderizarLista(registros, destino, "Nenhuma roupa"),
        concluirRolagem() {
            const callbacks = [...timers.values()];
            timers.clear();
            callbacks.forEach(callback => callback());
        },
        card(indice = 0) {
            const elemento = destino.children[indice];
            const conteudo = elemento.children[1];
            const trilha = conteudo.children[1];
            const rodape = conteudo.children[2];
            const controles = rodape.children[0];
            return {
                elemento, trilha, paineis: trilha.children,
                anterior: controles.children[0], pagina: controles.children[1].children[0],
                proximo: controles.children[2], acoes: rodape.children[1]
            };
        }
    };
}

test("detalhes expansíveis mantêm o registro completo e informam seu estado aos leitores de tela", () => {
    const ui = criarInterface();
    ui.renderizar([roupa]);
    const card = ui.card();
    const resumo = card.elemento.children[2];
    const detalhes = resumo.children[4].children[0];
    assert.equal(detalhes.atributos["aria-expanded"], "false");
    assert.equal(detalhes.atributos["aria-controls"], card.elemento.children[1].id);
    detalhes.disparar("click");
    assert.equal(detalhes.atributos["aria-expanded"], "true");
    assert.equal(card.elemento.atributos["data-expandido"], "true");
    card.proximo.disparar("click");
    detalhes.disparar("click");
    assert.equal(detalhes.atributos["aria-expanded"], "false");
    detalhes.disparar("click");
    assert.equal(card.pagina.textContent, "2 de 3");
    assert.ok(card.elemento.textContent.includes(roupa.descricao.trim()));
    resumo.children[4].children[1].disparar("click");
    assert.equal(ui.editadas[0], roupa);
});

test("painéis preservam todos os dados e textos longos, sem criar páginas vazias de responsável", () => {
    const ui = criarInterface();
    const original = JSON.stringify(roupa);
    ui.renderizar([roupa, { ...roupa, tipoPosse: "Disponível" }]);
    const emprestada = ui.card(), disponivel = ui.card(1);
    assert.equal(emprestada.paineis.length, 3);
    assert.equal(disponivel.paineis.length, 1);
    for (const [campo, valor] of Object.entries(roupa)) assert.ok(emprestada.elemento.textContent.includes(valor.trim()), campo);
    assert.ok(emprestada.paineis[0].textContent.includes(roupa.descricao.trim()));
    assert.equal(emprestada.paineis[0].children[1].children[1].textContent, roupa.tipo);
    assert.notEqual(emprestada.trilha.id, disponivel.trilha.id);
    assert.equal(JSON.stringify(roupa), original);
});

test("setas respeitam os limites e os cards mantêm navegação independente", () => {
    const ui = criarInterface();
    ui.renderizar([roupa, roupa]);
    const a = ui.card(), b = ui.card(1);
    assert.equal(a.anterior.disabled, true);
    for (let i = 0; i < 6; i++) a.proximo.disparar("click");
    assert.equal(a.pagina.textContent, "3 de 3");
    assert.equal(a.proximo.disabled, true);
    assert.equal(b.pagina.textContent, "1 de 3");
    assert.equal(a.paineis[2].inert, false);
    assert.equal(a.paineis[0].inert, true);
    assert.equal(a.paineis[0].tabIndex, -1);
    a.anterior.disparar("click");
    assert.equal(a.pagina.textContent, "2 de 3");
    assert.equal(a.proximo.atributos["aria-controls"], a.trilha.id);
});

test("deslizamento nativo sincroniza o contador e o painel acessível sem recriar o card", () => {
    const ui = criarInterface();
    ui.renderizar([roupa]);
    const card = ui.card(), foto = card.elemento.children[0];
    card.trilha.scrollLeft = card.trilha.clientWidth * 2;
    card.trilha.disparar("scroll");
    ui.concluirRolagem();
    assert.equal(card.pagina.textContent, "3 de 3");
    assert.match(card.pagina.atributos["aria-label"], /Responsável/);
    assert.equal(card.paineis[2].atributos["aria-hidden"], "false");
    assert.equal(card.paineis[1].atributos["aria-hidden"], "true");
    assert.equal(card.elemento.children[0], foto);
});

test("cliques rápidos durante a animação avançam sem voltar para o painel anterior", () => {
    const ui = criarInterface({ rolagemGradual: true });
    ui.renderizar([roupa]);
    const card = ui.card();
    card.proximo.disparar("click");
    card.proximo.disparar("click");
    card.proximo.disparar("click");
    assert.equal(card.trilha.rolagens.at(-1).left, 2 * card.trilha.clientWidth);
    card.trilha.scrollLeft = 2 * card.trilha.clientWidth;
    card.trilha.disparar("scroll");
    ui.concluirRolagem();
    assert.equal(card.pagina.textContent, "3 de 3");
});

test("teclado navega sem capturar atalhos ou impedir a leitura vertical de textos longos", () => {
    const ui = criarInterface();
    ui.renderizar([roupa]);
    const card = ui.card();
    assert.equal(card.trilha.disparar("keydown", { key: "ArrowRight" }).impedido, true);
    assert.equal(card.pagina.textContent, "2 de 3");
    card.trilha.disparar("keydown", { key: "End" });
    assert.equal(card.pagina.textContent, "3 de 3");
    assert.equal(card.trilha.focado, true);
    assert.equal(card.trilha.disparar("keydown", { key: "Home", target: card.paineis[2] }).impedido, undefined);
    assert.equal(card.trilha.disparar("keydown", { key: "ArrowLeft", altKey: true }).impedido, undefined);
    card.trilha.disparar("keydown", { key: "Home" });
    assert.equal(card.pagina.textContent, "1 de 3");
});

test("redimensionamento preserva o painel inclusive após ocultar e reabrir a lista", () => {
    const ui = criarInterface();
    ui.renderizar([roupa]);
    const card = ui.card();
    card.proximo.disparar("click");
    card.proximo.disparar("click");
    ui.observadores[0].redimensionar(320);
    assert.equal(card.trilha.scrollLeft, 640);
    assert.equal(card.trilha.rolagens.at(-1).behavior, "instant");
    ui.observadores[0].redimensionar(0);
    card.trilha.scrollLeft = 0;
    ui.observadores[0].redimensionar(320);
    ui.concluirRolagem();
    assert.equal(card.trilha.scrollLeft, 640);
    assert.equal(card.pagina.textContent, "3 de 3");
});

test("recarregar e esvaziar resultados liberam observadores e temporizadores", () => {
    const ui = criarInterface();
    ui.renderizar([roupa]);
    ui.card().proximo.disparar("click");
    assert.equal(ui.timers.size, 1);
    ui.renderizar([roupa]);
    assert.equal(ui.observadores[0].desconectado, true);
    assert.equal(ui.timers.size, 0);
    ui.renderizar([]);
    assert.equal(ui.observadores[1].desconectado, true);
    assert.equal(ui.destino.textContent, "Nenhuma roupa");
});

test("navegação respeita movimento reduzido e limpa o fallback de redimensionamento", () => {
    const ui = criarInterface({ reduzirMovimento: true, semObservador: true });
    ui.renderizar([roupa]);
    const card = ui.card();
    card.proximo.disparar("click");
    assert.equal(card.trilha.rolagens.at(-1).behavior, "instant");
    assert.equal(ui.ouvintesJanela.size, 1);
    ui.renderizar([]);
    assert.equal(ui.ouvintesJanela.size, 0);
    assert.equal(ui.timers.size, 0);
});

test("editar e excluir continuam apontando para o registro exibido em qualquer painel", () => {
    const ui = criarInterface();
    ui.renderizar([roupa]);
    const card = ui.card();
    card.proximo.disparar("click");
    card.acoes.children[0].disparar("click");
    card.acoes.children[1].disparar("click");
    assert.equal(ui.editadas[0], roupa);
    assert.equal(ui.excluidas[0], roupa);
});
