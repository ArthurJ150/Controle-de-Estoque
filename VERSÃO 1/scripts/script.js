const btAdicionar = document.getElementById("btAdicionar");
const btVerLista = document.getElementById("btVerLista");
const btPesquisar = document.getElementById("btPesquisar");
const btGerenciarClasses = document.getElementById("btGerenciarClasses");
const btInicio = document.getElementById("btInicio");
const cbPularInicio = document.getElementById("cbPularInicio");
const slClasseAtual = document.getElementById("slClasseAtual");
const formCriarClasse = document.getElementById("formCriarClasse");
const camposDefinicaoClasse = document.getElementById("camposDefinicaoClasse");
const formRegistroClasse = document.getElementById("formRegistroClasse");
const camposRegistroClasse = document.getElementById("camposRegistroClasse");
const secaoListaClasse = document.getElementById("secaoListaClasse");
const outListaClasse = document.getElementById("outListaClasse");
const inBuscaClasse = document.getElementById("inBuscaClasse");
const formRoupa = document.getElementById("formRoupa");
const outLista = document.getElementById("outLista");
const formPesquisa = document.getElementById("formPesquisa");
const outResultadoBusca = document.getElementById("outResultadoBusca");
const resumoBusca = document.getElementById("resumoBusca");
const btExecutarPesquisa = document.getElementById("btExecutarPesquisa");
const btEtapaAnterior = document.getElementById("btEtapaAnterior");
const btProximaEtapa = document.getElementById("btProximaEtapa");
const btSalvarRoupa = document.getElementById("btSalvarRoupa");
const btCancelarEdicao = document.getElementById("btCancelarEdicao");
const camposResponsavelRoupa = document.getElementById("camposResponsavelRoupa");
const campos = {
    tipo: document.getElementById("inTipoRoupa"),
    cor: document.getElementById("inCorRoupa"),
    tamanho: document.getElementById("inTamanhoRoupa"),
    descricao: document.getElementById("inDescricaoRoupa"),
    responsavel: document.getElementById("inResponsavel"),
    cpf: document.getElementById("inCpfPessoa"),
    telefone: document.getElementById("inTelefonePessoa"),
    email: document.getElementById("inEmailPessoa"),
    endereco: document.getElementById("inEnderecoPessoa"),
    tipoPosse: document.getElementById("slTipoPosse"),
    duracaoPosse: document.getElementById("inDuracaoPosse")
};

const inImagemArquivo = document.getElementById("inImagemArquivo");
const previaImagem = document.getElementById("previaImagem");
const statusImagem = document.getElementById("statusImagem");
const btAbrirCamera = document.getElementById("btAbrirCamera");
const btEnviarImagem = document.getElementById("btEnviarImagem");
const btRemoverImagem = document.getElementById("btRemoverImagem");
const dialogoCamera = document.getElementById("dialogoCamera");
const videoCamera = document.getElementById("videoCamera");
const btCapturarImagem = document.getElementById("btCapturarImagem");
const TAMANHO_MAXIMO_IMAGEM = 2 * 1024 * 1024;
const TAMANHO_MAXIMO_ARQUIVO = 20 * 1024 * 1024;

const LINK_PLANILHA_ROUPAS = "https://docs.google.com/spreadsheets/d/1SbP0uImiZ0sfx0vT1ms1bwNGUVIZdMB-tEykvBdm1Rg/export?format=csv&gid=0";
const URL_API_PLANILHA = "https://script.google.com/macros/s/AKfycbwvEa4XI4mQrLCHnWrVq1mPurzjYDXhWTJ-QTdoo-P3U3Q01UHvem52lnP03SnGqCwe/exec";
const API_CONFIGURADA = /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(URL_API_PLANILHA);
const CHAVE_PULAR_INICIO = "acervo-pular-inicio";

let roupas = [];
const indiceBuscaRoupas = new WeakMap();
const indiceBuscaRegistrosClasse = new WeakMap();
let roupaEmEdicao = null;
let dadosCarregados = false;
let carregamentoEmAndamento = null;
let opcoesDisponiveis = false;
let opcoesCarregadas;
let imagemAtual = "";
let fluxoCamera = null;
let classesDisponiveis = [];
let classeAtualId = "roupas";
let registrosClasse = [];
let registroClasseEmEdicao = null;
let camposRegistroAtuais = [];

const campoBusca = {
    id: document.getElementById("inCodigoBusca"),
    cor: document.getElementById("inCorBusca"),
    tamanho: document.getElementById("inTamanhoBusca")
};

btAdicionar.addEventListener("click", () => {
    if (classeAtualId !== "roupas") {
        iniciarNovoRegistroClasse();
        return;
    }
    limparFormulario();
    interfaceRoupa.mostrarFormulario();
    interfaceRoupa.focarTipo();
});

btPesquisar.addEventListener("click", async () => {
    if (classeAtualId !== "roupas") {
        interfaceRoupa.mostrarListaClasse();
        inBuscaClasse.focus();
        return;
    }
    interfaceRoupa.mostrarPesquisa();
    opcoesCarregadas = opcoesCarregadas || carregarOpcoesAutocomplete();
    await Promise.all([carregarDados(), opcoesCarregadas]);
    if (!opcoesDisponiveis) interfaceRoupa.mostrarStatus("Não foi possível carregar as sugestões de cor e tamanho.", true);
});

btVerLista.addEventListener("click", () => {
    if (classeAtualId !== "roupas") {
        interfaceRoupa.mostrarListaClasse();
        carregarItensClasse();
        return;
    }
    interfaceRoupa.mostrarLista();
    carregarDados(true);
});

btCancelarEdicao.addEventListener("click", () => {
    limparFormulario();
    interfaceRoupa.mostrarLista();
    carregarDados();
});

btGerenciarClasses.addEventListener("click", async () => {
    await carregarClasses();
    renderizarClasses();
    interfaceRoupa.mostrarClasses();
});

btInicio.addEventListener("click", () => interfaceRoupa.mostrarInicio());
document.getElementById("btInicioAcervo").addEventListener("click", () => btVerLista.click());
document.getElementById("btInicioPesquisa").addEventListener("click", () => btPesquisar.click());
document.getElementById("btInicioCadastro").addEventListener("click", () => btAdicionar.click());
document.getElementById("btInicioClasses").addEventListener("click", () => btGerenciarClasses.click());
cbPularInicio.addEventListener("change", () => {
    try {
        localStorage.setItem(CHAVE_PULAR_INICIO, String(cbPularInicio.checked));
    } catch (erro) {
        console.error("Não foi possível salvar a preferência de início.", erro);
    }
    if (cbPularInicio.checked && document.body.dataset.modo === "inicio") {
        abrirAcervoInicial();
    }
});

slClasseAtual.addEventListener("change", () => selecionarClasse(slClasseAtual.value));
document.getElementById("inBuscaRapida").addEventListener("input", () => renderizarRoupas());
document.getElementById("slSituacaoLista").addEventListener("change", () => renderizarRoupas());
document.getElementById("btAtualizarLista").addEventListener("click", async evento => {
    const botao = evento.currentTarget;
    botao.disabled = true;
    botao.setAttribute("aria-busy", "true");
    try {
        await carregarDados(true);
    } finally {
        botao.disabled = false;
        botao.setAttribute("aria-busy", "false");
    }
});
document.getElementById("btAdicionarCampoClasse").addEventListener("click", adicionarCampoDefinicaoClasse);
document.getElementById("btCancelarRegistroClasse").addEventListener("click", () => {
    registroClasseEmEdicao = null;
    interfaceRoupa.mostrarListaClasse();
});
document.getElementById("btAdicionarRegistroClasse").addEventListener("click", iniciarNovoRegistroClasse);
inBuscaClasse.addEventListener("input", () => renderizarItensClasse());
formCriarClasse.addEventListener("submit", salvarClasse);
formRegistroClasse.addEventListener("submit", salvarRegistroClasse);

btEtapaAnterior.addEventListener("click", () => {
    if (interfaceRoupa.voltarPaginaFormulario()) return;
    const etapa = Number(document.querySelector(".etapa-formulario:not([hidden])").dataset.etapa);
    interfaceRoupa.mostrarEtapa(etapa - 1, true);
});

btAbrirCamera.addEventListener("click", abrirCamera);
btEnviarImagem.addEventListener("click", () => inImagemArquivo.click());
btRemoverImagem.addEventListener("click", removerImagem);
inImagemArquivo.addEventListener("change", async () => {
    const arquivo = inImagemArquivo.files?.[0];
    if (!arquivo) return;
    try {
        await definirImagem(await prepararImagem(arquivo));
    } catch (erro) {
        interfaceRoupa.mostrarStatus(erro.message, true);
    } finally {
        inImagemArquivo.value = "";
    }
});

btCapturarImagem.addEventListener("click", capturarImagem);
dialogoCamera.addEventListener("close", fecharCamera);
btProximaEtapa.addEventListener("click", () => {
    const etapaVisivel = document.querySelector(".etapa-formulario:not([hidden])");
    const areaAtual = interfaceRoupa.obterAreaValidacaoAtual();
    if (areaAtual && !validarCampos(areaAtual)) return;
    if (interfaceRoupa.avancarPaginaFormulario()) return;
    if (!validarCampos(etapaVisivel)) return;
    interfaceRoupa.mostrarEtapa(Number(etapaVisivel.dataset.etapa) + 1);
});

campos.telefone.addEventListener("input", () => {
    campos.telefone.value = formatarTelefone(campos.telefone.value);
    atualizarValidadeCampo(campos.telefone);
});

campos.tipoPosse.addEventListener("change", atualizarCamposPosse);

Object.values(campos).filter(campo => campo !== campos.telefone).forEach(campo => {
    campo.addEventListener("input", () => atualizarValidadeCampo(campo));
    campo.addEventListener("change", () => atualizarValidadeCampo(campo));
});

formRoupa.addEventListener("submit", salvarRoupa);
formPesquisa.addEventListener("submit", pesquisarRoupas);
formPesquisa.addEventListener("reset", () => {
    window.setTimeout(() => {
        resumoBusca.textContent = "";
        limparListaRenderizada(outResultadoBusca);
        interfaceRoupa.mostrarFiltrosPesquisa();
    });
});

async function pesquisarRoupas(evento) {
    evento.preventDefault();

    await carregarDados();
    const criterios = {
        id: campoBusca.id.value.trim(),
        cor: campoBusca.cor.value.trim(),
        tamanho: campoBusca.tamanho.value.trim()
    };

    if (!criterios.id && !criterios.cor && !criterios.tamanho) {
        resumoBusca.textContent = "Informe ao menos um critério de pesquisa.";
        limparListaRenderizada(outResultadoBusca);
        interfaceRoupa.mostrarFiltrosPesquisa();
        return;
    }

    const resultados = roupas.filter(roupa => {
        const idCorresponde = !criterios.id || String(roupa.id) === criterios.id;
        const corCorresponde = !criterios.cor || normalizarCabecalho(roupa.cor).includes(normalizarCabecalho(criterios.cor));
        const tamanhoCorresponde = !criterios.tamanho || normalizarCabecalho(roupa.tamanho) === normalizarCabecalho(criterios.tamanho);
        return idCorresponde && corCorresponde && tamanhoCorresponde;
    });

    resumoBusca.textContent = `${resultados.length} resultado(s)`;
    renderizarLista(resultados, outResultadoBusca, "Nenhuma roupa corresponde aos critérios informados.");
    interfaceRoupa.fecharTeclado();
    interfaceRoupa.mostrarResultadosPesquisa();
}

async function carregarOpcoesAutocomplete() {
    try {
        const resposta = await fetch("dados/opcoes-roupa.json");

        if (!resposta.ok) throw new Error("Não foi possível carregar as opções de pesquisa.");
        const opcoes = await resposta.json();
        preencherLista("listaCores", opcoes.cores);
        preencherLista("listaTamanhos", opcoes.tamanhos);
        opcoesDisponiveis = true;
    } catch (erro) {
        opcoesDisponiveis = false;
        console.error(erro);
    }
}

function preencherLista(idLista, opcoes) {
    const lista = document.getElementById(idLista);
    lista.replaceChildren(...opcoes.map(valor => {
        const opcao = document.createElement("option");
        opcao.value = valor;
        return opcao;
    }));
}

async function carregarClasses(mostrarErro = true) {
    try {
        if (!API_CONFIGURADA) throw new Error("Configure o Apps Script para criar e consultar classes.");
        classesDisponiveis = await carregarClassesJSONP();
        atualizarSeletorClasses();
        renderizarClasses();
        return true;
    } catch (erro) {
        if (mostrarErro) interfaceRoupa.mostrarStatus(erro.message || "Não foi possível carregar as classes.", true);
        return false;
    }
}

function atualizarSeletorClasses() {
    slClasseAtual.replaceChildren();
    const roupas = document.createElement("option");
    roupas.value = "roupas";
    roupas.textContent = "Roupas";
    slClasseAtual.appendChild(roupas);
    classesDisponiveis
        .filter(classe => Array.isArray(classe.campos) && classe.campos.length > 0)
        .forEach(classe => {
        const opcao = document.createElement("option");
        opcao.value = classe.id;
        opcao.textContent = classe.nome;
        slClasseAtual.appendChild(opcao);
    });
    slClasseAtual.value = classeAtualId;
}

function selecionarClasse(id) {
    const classe = classesDisponiveis.find(item => item.id === id);
    const roupas = id === "roupas";
    if (!roupas && (!classe || !Array.isArray(classe.campos) || !classe.campos.length)) {
        interfaceRoupa.mostrarStatus(
            "A configuração dos campos desta classe não foi carregada. Publique a versão atual do Apps Script e atualize a página.",
            true
        );
        return;
    }
    classeAtualId = id;
    document.body.dataset.classe = id;
    slClasseAtual.value = id;
    document.getElementById("tituloAplicacao").textContent = roupas ? "Roupas" : classe?.nome || "Acervo";
    document.getElementById("descricaoAplicacao").textContent = roupas
        ? "Peças, disponibilidade e empréstimos."
        : "Registros organizados pelos campos desta classe.";
    btVerLista.querySelector("span").textContent = "Acervo";
    btPesquisar.querySelector("span").textContent = roupas ? "Pesquisar" : "Buscar";
    btAdicionar.querySelector("span").textContent = roupas ? "Nova roupa" : "Novo item";
    document.getElementById("textoInicioCadastro").textContent = roupas ? "Nova roupa" : "Novo item";
    document.getElementById("tituloListaClasse").textContent = "Registros";
    registrosClasse = [];
    if (roupas) {
        interfaceRoupa.mostrarLista();
        carregarDados(true);
    } else {
        interfaceRoupa.mostrarListaClasse();
        carregarItensClasse();
    }
}

function renderizarClasses() {
    const lista = document.getElementById("listaClasses");
    lista.replaceChildren();
    const todas = [{ id: "roupas", nome: "Roupas", campos: [] }, ...classesDisponiveis];
    todas.forEach(classe => {
        const item = document.createElement("article");
        const emUso = classe.id === classeAtualId;
        item.className = emUso ? "classe-existente classe-em-uso" : "classe-existente";
        const nome = document.createElement("strong");
        nome.textContent = classe.nome;
        const detalhes = document.createElement("span");
        const camposDisponiveis = classe.id === "roupas" ||
            (Array.isArray(classe.campos) && classe.campos.length > 0);
        detalhes.textContent = classe.id === "roupas"
            ? "Classe original do acervo de roupas."
            : camposDisponiveis
                ? `${classe.campos.length} campo(s) configurado(s).`
                : "Campos indisponíveis. Publique a versão atual do Apps Script.";
        const abrir = document.createElement("button");
        abrir.type = "button";
        abrir.className = "botao-secundario";
        abrir.textContent = emUso ? "Em uso" : "Abrir seção";
        abrir.disabled = !camposDisponiveis || emUso;
        if (camposDisponiveis && !emUso) {
            abrir.addEventListener("click", () => {
                selecionarClasse(classe.id);
            });
        }
        item.append(nome, detalhes, abrir);
        lista.appendChild(item);
    });
}

function adicionarCampoDefinicaoClasse() {
    if (camposDefinicaoClasse.children.length >= 30) {
        interfaceRoupa.mostrarStatus("Cada classe pode ter no máximo 30 campos.", true);
        return;
    }
    const linha = document.createElement("div");
    linha.className = "linha-campo-classe";

    const rotulo = document.createElement("label");
    rotulo.className = "campo-formulario";
    const textoRotulo = document.createElement("span");
    textoRotulo.textContent = "Pergunta ou informação *";
    const entradaRotulo = document.createElement("input");
    entradaRotulo.type = "text";
    entradaRotulo.maxLength = 80;
    entradaRotulo.placeholder = "Ex.: Fabricante";
    entradaRotulo.required = true;
    rotulo.append(textoRotulo, entradaRotulo);

    const tipo = document.createElement("label");
    tipo.className = "campo-formulario";
    const textoTipo = document.createElement("span");
    textoTipo.textContent = "Tipo de resposta";
    const selecaoTipo = document.createElement("select");
    [
        ["texto", "Texto curto"],
        ["texto_longo", "Texto longo"],
        ["numero", "Número"],
        ["data", "Data"],
        ["selecao", "Lista de opções"],
        ["imagem", "Imagem"]
    ].forEach(([valor, rotuloTipo]) => {
        const opcao = document.createElement("option");
        opcao.value = valor;
        opcao.textContent = rotuloTipo;
        selecaoTipo.appendChild(opcao);
    });
    tipo.append(textoTipo, selecaoTipo);

    const obrigatorio = document.createElement("label");
    obrigatorio.className = "campo-obrigatorio-classe";
    const entradaObrigatorio = document.createElement("input");
    entradaObrigatorio.type = "checkbox";
    entradaObrigatorio.checked = true;
    obrigatorio.append(entradaObrigatorio, document.createTextNode("Obrigatório"));

    const remover = document.createElement("button");
    remover.type = "button";
    remover.className = "botao-secundario";
    remover.textContent = "Remover";
    remover.setAttribute("aria-label", "Remover campo");
    remover.addEventListener("click", () => linha.remove());

    const opcoes = document.createElement("label");
    opcoes.className = "campo-formulario opcoes-campo-classe";
    const textoOpcoes = document.createElement("span");
    textoOpcoes.textContent = "Opções (uma por linha)";
    const entradaOpcoes = document.createElement("textarea");
    entradaOpcoes.rows = 3;
    entradaOpcoes.maxLength = 5000;
    entradaOpcoes.placeholder = "Ex.: Em uso\nEm manutenção";
    opcoes.append(textoOpcoes, entradaOpcoes);
    opcoes.hidden = true;
    selecaoTipo.addEventListener("change", () => {
        opcoes.hidden = selecaoTipo.value !== "selecao";
        entradaOpcoes.required = selecaoTipo.value === "selecao";
    });

    linha.append(rotulo, tipo, obrigatorio, remover, opcoes);
    camposDefinicaoClasse.appendChild(linha);
}

function obterDefinicaoCamposClasse() {
    return [...camposDefinicaoClasse.children].map((linha, indice) => {
        const controles = linha.querySelectorAll("input, select, textarea");
        const tipo = controles[1].value;
        const campo = {
            id: `campo_${indice + 1}`,
            rotulo: controles[0].value.trim(),
            tipo,
            obrigatorio: controles[2].checked
        };
        if (tipo === "selecao") {
            campo.opcoes = controles[3].value.split(/\r?\n/).map(opcao => opcao.trim()).filter(Boolean);
        }
        return campo;
    });
}

async function salvarClasse(evento) {
    evento.preventDefault();
    if (!formCriarClasse.reportValidity()) return;
    const camposNovos = obterDefinicaoCamposClasse();
    if (!camposNovos.length) {
        interfaceRoupa.mostrarStatus("Adicione pelo menos um campo à classe.", true);
        return;
    }
    const botao = document.getElementById("btSalvarClasse");
    botao.disabled = true;
    try {
        if (!API_CONFIGURADA) throw new Error("Configure o Apps Script para criar classes.");
        await enviarAcaoAppsScript("createClass", {
            nome: document.getElementById("inNomeClasse").value.trim(),
            campos: camposNovos
        });
        document.getElementById("inNomeClasse").value = "";
        camposDefinicaoClasse.replaceChildren();
        adicionarCampoDefinicaoClasse();
        const carregou = await carregarClasses(false);
        renderizarClasses();
        interfaceRoupa.mostrarStatus(carregou
            ? "Classe criada. Os registros dela serão armazenados em uma aba própria da planilha."
            : "Classe criada, mas a lista de classes não foi atualizada. Abra Gerenciar classes para tentar novamente.",
        !carregou);
    } catch (erro) {
        interfaceRoupa.mostrarStatus(erro.message || "Não foi possível criar a classe.", true);
    } finally {
        botao.disabled = false;
    }
}

function classeSelecionada() {
    return classesDisponiveis.find(classe => classe.id === classeAtualId);
}

function criarCampoRegistroClasse(campo, valor = "") {
    const grupo = document.createElement("label");
    grupo.className = "campo-formulario";
    grupo.dataset.idCampo = campo.id;
    const rotulo = document.createElement("span");
    rotulo.textContent = campo.rotulo + (campo.obrigatorio ? " *" : "");
    grupo.appendChild(rotulo);

    if (campo.tipo === "imagem") {
        grupo.classList.add("campo-imagem-classe");
        grupo.dataset.valor = valor || "";
        const arquivo = document.createElement("input");
        arquivo.type = "file";
        arquivo.accept = "image/*";
        arquivo.hidden = true;
        const previa = document.createElement("img");
        previa.alt = `Prévia: ${campo.rotulo}`;
        previa.hidden = true;
        const status = document.createElement("small");
        status.className = "ajuda-campo";
        const selecionar = document.createElement("button");
        selecionar.type = "button";
        selecionar.className = "botao-secundario";
        selecionar.textContent = "Escolher imagem";
        selecionar.addEventListener("click", () => arquivo.click());
        const remover = document.createElement("button");
        remover.type = "button";
        remover.className = "botao-secundario";
        remover.textContent = "Remover imagem";
        remover.hidden = !valor;
        remover.addEventListener("click", () => {
            grupo.dataset.valor = "";
            previa.removeAttribute("src");
            previa.hidden = true;
            remover.hidden = true;
            status.textContent = "Nenhuma imagem selecionada.";
        });
        arquivo.addEventListener("change", async () => {
            const imagem = arquivo.files?.[0];
            if (!imagem) return;
            try {
                grupo.dataset.valor = await prepararImagem(imagem);
                previa.src = grupo.dataset.valor;
                previa.hidden = false;
                remover.hidden = false;
                status.textContent = "Imagem pronta para salvar.";
            } catch (erro) {
                interfaceRoupa.mostrarStatus(erro.message, true);
            } finally {
                arquivo.value = "";
            }
        });
        grupo.append(arquivo, selecionar, previa, remover, status);
        if (valor) {
            const dados = obterDadosImagem(valor);
            const fontes = /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(valor) ? [valor] : dados.fontes;
            carregarImagemComAlternativas(previa, fontes, () => {
                status.textContent = "Não foi possível exibir a imagem atual.";
            });
            previa.hidden = !fontes.length;
            status.textContent = "Imagem pronta para salvar.";
        } else {
            status.textContent = "Nenhuma imagem selecionada.";
        }
        return grupo;
    }

    let controle;
    if (campo.tipo === "texto_longo") {
        controle = document.createElement("textarea");
        controle.rows = 4;
        controle.maxLength = 5000;
    } else if (campo.tipo === "selecao") {
        controle = document.createElement("select");
        const vazia = document.createElement("option");
        vazia.value = "";
        vazia.textContent = "Selecione uma opção";
        controle.appendChild(vazia);
        campo.opcoes.forEach(valorOpcao => {
            const opcao = document.createElement("option");
            opcao.value = valorOpcao;
            opcao.textContent = valorOpcao;
            controle.appendChild(opcao);
        });
    } else {
        controle = document.createElement("input");
        controle.type = campo.tipo === "numero" ? "number" : campo.tipo === "data" ? "date" : "text";
        if (campo.tipo === "numero") controle.step = "any";
        if (campo.tipo === "texto") controle.maxLength = 500;
    }
    controle.required = campo.obrigatorio;
    controle.dataset.idCampo = campo.id;
    controle.value = valor || "";
    grupo.appendChild(controle);
    return grupo;
}

function iniciarNovoRegistroClasse(registro = null) {
    const classe = classeSelecionada();
    if (!classe) {
        interfaceRoupa.mostrarStatus("Selecione uma classe válida antes de adicionar registros.", true);
        return;
    }
    registroClasseEmEdicao = registro?.id || null;
    document.getElementById("tituloRegistroClasse").textContent = registro ? `Editar ${classe.nome}` : `Novo registro: ${classe.nome}`;
    camposRegistroAtuais = classe.campos;
    camposRegistroClasse.replaceChildren(...classe.campos.map(campo =>
        criarCampoRegistroClasse(campo, registro?.values?.[campo.id] || "")
    ));
    interfaceRoupa.mostrarFormularioClasse();
}

async function salvarRegistroClasse(evento) {
    evento.preventDefault();
    if (!formRegistroClasse.reportValidity()) return;
    const classe = classeSelecionada();
    if (!classe) return;
    const values = {};
    for (const campo of camposRegistroAtuais) {
        const grupo = camposRegistroClasse.querySelector(`[data-id-campo="${campo.id}"]`);
        const valor = campo.tipo === "imagem"
            ? grupo.dataset.valor || ""
            : grupo.querySelector("[data-id-campo]").value.trim();
        if (campo.obrigatorio && !valor) {
            interfaceRoupa.mostrarStatus(`Preencha o campo "${campo.rotulo}".`, true);
            if (campo.tipo !== "imagem") grupo.querySelector("[data-id-campo]").focus();
            return;
        }
        values[campo.id] = valor;
    }
    const botao = document.getElementById("btSalvarRegistroClasse");
    botao.disabled = true;
    try {
        if (!API_CONFIGURADA) throw new Error("Configure o Apps Script para salvar registros.");
        const resultado = await enviarAcaoAppsScript(registroClasseEmEdicao ? "updateItem" : "createItem",
            { classId: classe.id, values }, registroClasseEmEdicao);
        registroClasseEmEdicao = null;
        interfaceRoupa.mostrarListaClasse();
        const carregou = await carregarItensClasse();
        const avisos = Array.isArray(resultado.avisos)
            ? resultado.avisos.filter(aviso => typeof aviso === "string")
            : [];
        let mensagem = carregou ? "Registro salvo na planilha." :
            "Registro salvo, mas não foi possível atualizar a lista. Clique em Lista para tentar novamente.";
        if (avisos.length) mensagem += " " + avisos.join(" ");
        interfaceRoupa.mostrarStatus(mensagem, !carregou || avisos.length > 0);
    } catch (erro) {
        interfaceRoupa.mostrarStatus(erro.message || "Não foi possível salvar o registro.", true);
    } finally {
        botao.disabled = false;
    }
}

async function carregarItensClasse() {
    const classe = classeSelecionada();
    if (!classe) return false;
    try {
        registrosClasse = await carregarItensJSONP(classe.id);
        renderizarItensClasse();
        return true;
    } catch (erro) {
        renderizarItensClasse("A lista não foi carregada. Clique em Lista para tentar novamente.");
        interfaceRoupa.mostrarStatus(erro.message || "Não foi possível carregar os registros.", true);
        return false;
    }
}

function renderizarItensClasse(mensagem = "") {
    outListaClasse.replaceChildren();
    const classe = classeSelecionada();
    if (!classe) return;
    if (mensagem) {
        const aviso = document.createElement("p");
        aviso.className = "mensagem-lista-classe";
        aviso.textContent = mensagem;
        outListaClasse.appendChild(aviso);
        return;
    }
    const termo = normalizarCabecalho(inBuscaClasse.value);
    const filtrados = registrosClasse.filter(registro => {
        let texto = indiceBuscaRegistrosClasse.get(registro);
        if (texto === undefined) {
            texto = normalizarCabecalho(Object.values(registro.values).join(" "));
            indiceBuscaRegistrosClasse.set(registro, texto);
        }
        return !termo || texto.includes(termo);
    });
    if (!filtrados.length) {
        const vazio = document.createElement("p");
        vazio.className = "mensagem-lista-classe";
        vazio.textContent = registrosClasse.length
            ? "Nenhum registro corresponde à pesquisa."
            : "Nenhum registro cadastrado nesta classe.";
        outListaClasse.appendChild(vazio);
        return;
    }

    filtrados.forEach(registro => {
        const cartao = document.createElement("article");
        cartao.className = "registro-classe";
        const campoTitulo = classe.campos.find(campo => campo.tipo !== "imagem" && registro.values[campo.id]);
        const titulo = document.createElement("h3");
        titulo.textContent = campoTitulo ? registro.values[campoTitulo.id] : `${classe.nome} · ${registro.id.slice(0, 8)}`;
        cartao.appendChild(titulo);
        classe.campos.forEach(campo => {
            const valor = registro.values[campo.id] || "";
            if (campo.tipo === "imagem") {
                if (!valor) return;
                const dados = obterDadosImagem(valor);
                if (dados.fontes.length) {
                    const imagem = document.createElement("img");
                    imagem.alt = campo.rotulo;
                    imagem.loading = "lazy";
                    carregarImagemComAlternativas(imagem, dados.fontes, () => {
                        const link = criarLinkImagem(dados);
                        cartao.appendChild(link);
                    });
                    cartao.appendChild(imagem);
                } else {
                    const textoImagem = document.createElement("p");
                    textoImagem.textContent = `${campo.rotulo}: imagem indisponível`;
                    cartao.appendChild(textoImagem);
                }
                return;
            }
            const paragrafo = document.createElement("p");
            const rotulo = document.createElement("strong");
            rotulo.textContent = `${campo.rotulo}: `;
            paragrafo.append(rotulo, document.createTextNode(valor || "não informado"));
            cartao.appendChild(paragrafo);
        });
        const acoes = document.createElement("div");
        acoes.className = "acoes-registro-classe";
        const editar = document.createElement("button");
        editar.type = "button";
        editar.textContent = "Editar";
        editar.addEventListener("click", () => iniciarNovoRegistroClasse(registro));
        const excluir = document.createElement("button");
        excluir.type = "button";
        excluir.className = "botao-excluir";
        excluir.textContent = "Excluir";
        excluir.addEventListener("click", () => excluirRegistroClasse(registro));
        acoes.append(editar, excluir);
        cartao.appendChild(acoes);
        outListaClasse.appendChild(cartao);
    });
}

async function excluirRegistroClasse(registro) {
    const classe = classeSelecionada();
    if (!classe || !confirm(`Excluir este registro de "${classe.nome}"? Essa ação não pode ser desfeita.`)) return;
    try {
        if (!API_CONFIGURADA) throw new Error("Configure o Apps Script para excluir registros.");
        await enviarAcaoAppsScript("deleteItem", { classId: classe.id }, registro.id);
        if (await carregarItensClasse()) interfaceRoupa.mostrarStatus("Registro excluído da planilha.");
    } catch (erro) {
        interfaceRoupa.mostrarStatus(erro.message || "Não foi possível excluir o registro.", true);
    }
}

function normalizarCabecalho(valor) {
    return String(valor || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

function obterIndiceBuscaRoupa(roupa) {
    let indice = indiceBuscaRoupas.get(roupa);
    if (!indice) {
        indice = {
            campos: [roupa.id, roupa.tipo, roupa.nome, roupa.cor, roupa.tamanho, roupa.responsavel]
                .map(normalizarCabecalho),
            posse: normalizarCabecalho(roupa.tipoPosse),
            responsavel: normalizarCabecalho(roupa.responsavel)
        };
        indiceBuscaRoupas.set(roupa, indice);
    }
    return indice;
}

function separarLinhaCSV(linha) {
    const camposCSV = [];
    let campo = "";
    let entreAspas = false;

    for (let indice = 0; indice < linha.length; indice++) {
        const caractere = linha[indice];
        if (caractere === '"') {
            if (entreAspas && linha[indice + 1] === '"') {
                campo += '"';
                indice++;
            } else {
                entreAspas = !entreAspas;
            }
        } else if (caractere === "," && !entreAspas) {
            camposCSV.push(campo.trim());
            campo = "";
        } else {
            campo += caractere;
        }
    }

    camposCSV.push(campo.trim());
    return camposCSV;
}

function converterCSV(csv) {
    const linhas = csv.trim().split(/\r?\n/).filter(linha => linha.trim());
    if (linhas.length < 2) return [];

    const cabecalhos = separarLinhaCSV(linhas[0]).map(normalizarCabecalho);
    return linhas.slice(1).map((linha, indice) => {
        const valores = separarLinhaCSV(linha);
        const dados = {};
        cabecalhos.forEach((cabecalho, coluna) => {
            dados[cabecalho] = valores[coluna] || "";
        });
        return {
            id: dados.id || String(indice + 2),
            tipo: dados.tipo || dados.nome || dados.nomeroupa || dados.nomedaroupa || "",
            cor: dados.cor || dados.corroupa || "",
            tamanho: dados.tamanho || "",
            descricao: dados.descricao || "",
            responsavel: dados.responsavel || "",
            cpf: dados.cpf || "",
            telefone: dados.telefone || "",
            email: dados.email || "",
            endereco: dados.endereco || "",
            tipoPosse: dados.tipoposse || dados.tipodeposse || "",
            duracaoPosse: dados.duracaodaposse || dados.duracaoposse || "",
            imagens: dados.imagens || ""
        };
    }).filter(roupa => Object.entries(roupa).some(([chave, valor]) => chave !== "id" && valor));
}

const requisicoesListaJSONP = new Map();
const ignorarRespostaListaJSONP = () => {};
// O receptor continua disponível para descartar respostas de consultas já encerradas.
window.receberListaRoupas = new Proxy(Object.create(null), {
    get: (alvo, requestId) => requisicoesListaJSONP.get(requestId) || ignorarRespostaListaJSONP
});

function solicitarJSONP(acao, parametros = {}, tentativa = 0) {
    return new Promise((resolve, reject) => {
        const requestId = `${acao}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const script = document.createElement("script");
        let finalizado = false;
        const timeout = window.setTimeout(() => finalizar(new Error("Tempo esgotado ao consultar a planilha.")), 60000);

        function finalizar(erro, resultado) {
            if (finalizado) return;
            finalizado = true;
            window.clearTimeout(timeout);
            requisicoesListaJSONP.delete(requestId);
            script.remove();
            if (erro) reject(erro);
            else resolve(resultado);
        }

        requisicoesListaJSONP.set(requestId, resultado => {
            if (!resultado.ok) {
                const erro = new Error(resultado.error || "Não foi possível consultar a planilha.");
                erro.codigo = resultado.codigo;
                finalizar(erro);
            } else if (!Array.isArray(resultado.data)) finalizar(new Error("O Apps Script devolveu uma lista inválida."));
            else finalizar(null, resultado.data);
        });
        script.onerror = () => finalizar(new Error("Não foi possível conectar ao Apps Script."));
        const consulta = { action: acao, callback: `receberListaRoupas.${requestId}`, requestId, _: String(Date.now()), ...parametros };
        const query = Object.entries(consulta)
            .map(([chave, valor]) => `${encodeURIComponent(chave)}=${encodeURIComponent(valor)}`)
            .join("&");
        script.src = `${URL_API_PLANILHA}?${query}`;
        try {
            document.head.appendChild(script);
        } catch {
            finalizar(new Error("Não foi possível iniciar a consulta à planilha."));
        }
    }).catch(erro => {
        if (acao === "list" && erro.codigo === "PLANILHA_OCUPADA" && tentativa < 2) {
            return new Promise(resolve => window.setTimeout(resolve, 1000 * (tentativa + 1)))
                .then(() => solicitarJSONP(acao, parametros, tentativa + 1));
        }
        throw erro;
    });
}

function carregarListaJSONP(tentativa = 0) {
    return solicitarJSONP("list", {}, tentativa);
}

function carregarClassesJSONP() {
    return solicitarJSONP("classes");
}

function carregarItensJSONP(classId) {
    return solicitarJSONP("items", { classId });
}

async function carregarDados(atualizar = false) {
    if (carregamentoEmAndamento) {
        const carregou = await carregamentoEmAndamento;
        return atualizar ? carregarDados(true) : carregou;
    }
    if (dadosCarregados && !atualizar) return true;

    btVerLista.disabled = true;
    btPesquisar.disabled = true;
    btExecutarPesquisa.disabled = true;
    interfaceRoupa.mostrarStatus("Carregando roupas da planilha...");
    carregamentoEmAndamento = (async () => {
        try {
            if (API_CONFIGURADA) {
                roupas = await carregarListaJSONP();
            } else {
                const resposta = await fetch(LINK_PLANILHA_ROUPAS);
                if (!resposta.ok) throw new Error("Não foi possível acessar a planilha publicada.");
                roupas = converterCSV(await resposta.text());
                interfaceRoupa.mostrarStatus("Modo somente leitura. Configure o Apps Script para ativar inclusão, edição e exclusão.", true);
            }
            dadosCarregados = true;
            atualizarResumoAcervo();
            renderizarRoupas();
            if (API_CONFIGURADA) interfaceRoupa.mostrarStatus(`${roupas.length} roupa(s) carregada(s) da planilha.`);
            return true;
        } catch (erro) {
            dadosCarregados = false;
            atualizarResumoAcervo();
            renderizarRoupas("A lista não foi carregada. Clique em Lista para tentar novamente.");
            interfaceRoupa.mostrarStatus(erro.message || "Não foi possível carregar as roupas.", true);
            return false;
        } finally {
            btVerLista.disabled = false;
            btPesquisar.disabled = false;
            btExecutarPesquisa.disabled = false;
            carregamentoEmAndamento = null;
        }
    })();
    return carregamentoEmAndamento;
}

function renderizarRoupas(mensagemVazia = "Nenhuma roupa cadastrada na planilha.") {
    const termo = normalizarCabecalho(document.getElementById("inBuscaRapida").value);
    const situacao = document.getElementById("slSituacaoLista").value || "todas";
    const filtradas = roupas.filter(roupa => {
        const indice = obterIndiceBuscaRoupa(roupa);
        const correspondeTermo = !termo || indice.campos.some(valor => valor.includes(termo));
        const posse = indice.posse;
        const correspondeSituacao = situacao === "todas" ||
            (situacao === "disponivel" && posse === "disponivel") ||
            (situacao === "emprestimo" && posse.startsWith("emprestimo"));
        return correspondeTermo && correspondeSituacao;
    });
    const temDados = dadosCarregados || roupas.length > 0;
    document.getElementById("contadorRegistros").textContent = temDados
        ? `${filtradas.length} de ${roupas.length}` : "—";
    renderizarLista(filtradas, outLista, temDados && (termo || situacao !== "todas")
        ? "Nenhuma peça corresponde aos filtros. Tente outro termo ou situação." : mensagemVazia);
}

function atualizarResumoAcervo() {
    const temDados = dadosCarregados || roupas.length > 0;
    let totalDisponiveis = 0;
    let totalEmprestadas = 0;
    const responsaveis = new Set();
    roupas.forEach(roupa => {
        const indice = obterIndiceBuscaRoupa(roupa);
        if (indice.posse === "disponivel") totalDisponiveis++;
        if (indice.posse.startsWith("emprestimo")) {
            totalEmprestadas++;
            if (indice.responsavel) responsaveis.add(indice.responsavel);
        }
    });
    const totais = {
        totalPecas: roupas.length,
        totalDisponiveis,
        totalEmprestadas,
        totalResponsaveis: responsaveis.size
    };
    Object.entries(totais).forEach(([id, total]) => {
        document.getElementById(id).textContent = temDados ? String(total) : "—";
    });
    const situacao = document.getElementById("situacaoDados");
    situacao.textContent = dadosCarregados ? "Acervo atualizado" :
        temDados ? "Dados anteriores · atualização indisponível" : "Acervo não carregado";
    situacao.dataset.estado = dadosCarregados ? "atualizado" : "erro";
}

let sequenciaCarrosseisCards = 0;

function limparListaRenderizada(destino) {
    [...destino.children].forEach(card => card.limparNavegacao?.());
    destino.replaceChildren();
    destino.atualizarCarrosselLista?.();
}

function renderizarLista(lista, destino, mensagemVazia) {
    limparListaRenderizada(destino);
    if (lista.length === 0) {
        const vazio = document.createElement("p");
        vazio.className = "mensagem-vazia";
        vazio.textContent = mensagemVazia;
        destino.appendChild(vazio);
        return;
    }

    lista.forEach(roupa => {
        const card = document.createElement("article");
        card.className = "roupa-item";
        adicionarImagemCard(card, roupa.imagens, roupa.tipo || roupa.nome);

        const conteudo = document.createElement("div");
        conteudo.className = "conteudo-card";
        const cabecalho = document.createElement("div");
        cabecalho.className = "cabecalho-card";
        const titulo = document.createElement("h3");
        titulo.className = "titulo-card";
        titulo.textContent = roupa.tipo || roupa.nome || "Tipo não declarado";
        titulo.title = titulo.textContent;
        cabecalho.appendChild(titulo);
        adicionarTextoCard(cabecalho, "ID", roupa.id, "identificador-card");
        conteudo.appendChild(cabecalho);

        const indiceBusca = obterIndiceBuscaRoupa(roupa);
        const disponivel = indiceBusca.posse === "disponivel";
        const situacao = document.createElement("span");
        situacao.className = disponivel ? "situacao-card situacao-disponivel" : "situacao-card";
        situacao.textContent = disponivel ? "Disponível" :
            indiceBusca.posse.startsWith("emprestimo") ? "Emprestada" : "Posse não informada";
        cabecalho.appendChild(situacao);

        const carrossel = document.createElement("div");
        carrossel.className = "carrossel-card";
        carrossel.id = `informacoes-roupa-${++sequenciaCarrosseisCards}`;
        carrossel.tabIndex = 0;
        carrossel.setAttribute("role", "group");
        carrossel.setAttribute("aria-roledescription", "carrossel");
        carrossel.setAttribute("aria-label", `Informações de ${titulo.textContent}`);
        const nomesPaineis = ["Peça"];

        const informacoesRoupa = criarGrupoCard("Peça");
        adicionarTextoCard(informacoesRoupa, "Tipo", roupa.tipo || roupa.nome, "descricao-card");
        adicionarTextoCard(informacoesRoupa, "Tamanho", roupa.tamanho);
        adicionarTextoCard(informacoesRoupa, "Cor", roupa.cor);
        adicionarTextoCard(informacoesRoupa, "Descrição", roupa.descricao, "descricao-card");
        carrossel.appendChild(informacoesRoupa);

        if (!disponivel) {
            const informacoesEmprestimo = criarGrupoCard("Empréstimo");
            informacoesEmprestimo.classList.add("grupo-emprestimo-card");
            adicionarTextoCard(informacoesEmprestimo, "Tipo de posse", roupa.tipoPosse);
            adicionarTextoCard(informacoesEmprestimo, "Duração da posse", roupa.duracaoPosse);
            carrossel.appendChild(informacoesEmprestimo);

            const informacoesResponsavel = criarGrupoCard("Responsável");
            informacoesResponsavel.classList.add("grupo-responsavel-card");
            adicionarTextoCard(informacoesResponsavel, "Responsável", roupa.responsavel);
            adicionarTextoCard(informacoesResponsavel, "CPF", roupa.cpf);
            adicionarTextoCard(informacoesResponsavel, "Telefone", roupa.telefone);
            adicionarTextoCard(informacoesResponsavel, "E-mail", roupa.email);
            adicionarTextoCard(informacoesResponsavel, "Endereço", roupa.endereco);
            carrossel.appendChild(informacoesResponsavel);
            nomesPaineis.push("Empréstimo", "Responsável");
        }
        conteudo.appendChild(carrossel);

        const rodape = document.createElement("div");
        rodape.className = "rodape-card";
        rodape.appendChild(criarNavegacaoCard(card, carrossel, nomesPaineis));

        const acoes = document.createElement("div");
        acoes.className = "acoes-card";
        const editar = document.createElement("button");
        editar.type = "button";
        editar.textContent = "Editar";
        editar.disabled = !API_CONFIGURADA;
        editar.addEventListener("click", () => iniciarEdicao(roupa));
        const excluir = document.createElement("button");
        excluir.type = "button";
        excluir.textContent = "Excluir";
        excluir.className = "botao-excluir";
        excluir.disabled = !API_CONFIGURADA;
        excluir.addEventListener("click", () => excluirRoupa(roupa));
        acoes.append(editar, excluir);
        rodape.appendChild(acoes);
        conteudo.appendChild(rodape);
        conteudo.id = `${carrossel.id}-detalhes`;
        card.appendChild(conteudo);
        card.appendChild(criarResumoRegistro(roupa, card, conteudo.id, disponivel, situacao.textContent));
        destino.appendChild(card);
    });
    destino.atualizarCarrosselLista?.();
}

function criarResumoRegistro(roupa, card, idDetalhes, disponivel, textoSituacao) {
    const resumo = document.createElement("div");
    resumo.className = "resumo-registro";
    const identificacao = document.createElement("div");
    identificacao.className = "identificacao-registro";
    const nome = document.createElement("h3");
    nome.className = "nome-registro";
    nome.textContent = roupa.tipo || roupa.nome || "Tipo não declarado";
    nome.title = nome.textContent;
    const codigo = document.createElement("span");
    codigo.className = "codigo-registro";
    codigo.textContent = roupa.id ? `ID ${roupa.id}` : "Sem identificação";
    identificacao.append(nome, codigo);

    const variacao = document.createElement("div");
    variacao.className = "variacao-registro";
    const cor = document.createElement("span");
    cor.textContent = roupa.cor || "Cor não informada";
    const tamanho = document.createElement("span");
    tamanho.className = "tamanho-registro";
    tamanho.textContent = roupa.tamanho || "—";
    tamanho.setAttribute("aria-label", `Tamanho ${roupa.tamanho || "não informado"}`);
    variacao.append(cor, tamanho);

    const situacao = document.createElement("span");
    situacao.className = disponivel ? "situacao-card situacao-disponivel" : "situacao-card";
    if (textoSituacao === "Emprestada") situacao.classList.add("situacao-emprestimo");
    situacao.textContent = textoSituacao;

    const responsavel = document.createElement("span");
    responsavel.className = "responsavel-registro";
    responsavel.textContent = disponivel ? "No acervo" : roupa.responsavel || "Não informado";
    responsavel.title = responsavel.textContent;

    const acoes = document.createElement("div");
    acoes.className = "acoes-resumo-registro";
    const detalhes = document.createElement("button");
    detalhes.type = "button";
    detalhes.className = "botao-detalhes";
    detalhes.textContent = "Detalhes";
    detalhes.setAttribute("aria-label", `Detalhes de ${nome.textContent}, ID ${roupa.id || "não informado"}`);
    detalhes.setAttribute("aria-controls", idDetalhes);
    detalhes.setAttribute("aria-expanded", "false");
    let expandido = false;
    detalhes.addEventListener("click", () => {
        expandido = !expandido;
        card.setAttribute("data-expandido", String(expandido));
        detalhes.setAttribute("aria-expanded", String(expandido));
        card.atualizarPaineisCelular?.();
    });
    const editar = document.createElement("button");
    editar.type = "button";
    editar.className = "botao-editar-registro";
    editar.textContent = "Editar";
    editar.setAttribute("aria-label", `Editar ${nome.textContent}, ID ${roupa.id || "não informado"}`);
    editar.disabled = !API_CONFIGURADA;
    editar.addEventListener("click", () => iniciarEdicao(roupa));
    acoes.append(detalhes, editar);
    resumo.append(identificacao, variacao, situacao, responsavel, acoes);
    return resumo;
}

function separarTextoParaPagina(texto, cabe) {
    const caracteres = Array.from(texto);
    let inicio = 1, fim = caracteres.length, quantidade = 0;
    while (inicio <= fim) {
        const meio = Math.floor((inicio + fim) / 2);
        if (cabe(caracteres.slice(0, meio).join(""))) {
            quantidade = meio;
            inicio = meio + 1;
        } else fim = meio - 1;
    }
    if (quantidade < caracteres.length) {
        for (let i = quantidade - 1; i >= quantidade / 2; i--) {
            if (/\s/.test(caracteres[i])) { quantidade = i + 1; break; }
        }
    }
    return { parte: caracteres.slice(0, quantidade).join(""), restante: caracteres.slice(quantidade).join("") };
}

function paginarPaineisCelular(carrossel, originais, nomes) {
    carrossel.replaceChildren();
    const paginas = [], titulos = [];
    const cabe = pagina => pagina.scrollHeight <= pagina.clientHeight + 1;

    originais.forEach((original, grupo) => {
        let numeroPagina = 0;
        function novaPagina() {
            const pagina = original.cloneNode(false);
            pagina.classList.add("painel-card");
            pagina.inert = false;
            pagina.removeAttribute("aria-hidden");
            pagina.indiceGrupoOriginal = grupo;
            const titulo = original.firstElementChild.cloneNode(true);
            titulo.textContent = nomes[grupo] + (numeroPagina++ ? " · continuação" : "");
            pagina.appendChild(titulo);
            carrossel.appendChild(pagina);
            paginas.push(pagina);
            titulos.push(titulo.textContent);
            return pagina;
        }
        let pagina = novaPagina();
        [...original.children].slice(1).forEach(campo => {
            let copia = campo.cloneNode(true);
            pagina.appendChild(copia);
            if (cabe(pagina)) return;
            copia.remove();
            if (pagina.children.length > 1) pagina = novaPagina();
            pagina.appendChild(copia);
            if (cabe(pagina)) return;
            copia.remove();

            let restante = campo.lastChild.textContent;
            while (restante) {
                copia = campo.cloneNode(false);
                copia.append(campo.firstElementChild.cloneNode(true), document.createTextNode(""));
                pagina.appendChild(copia);
                const medir = parte => { copia.lastChild.textContent = parte; return cabe(pagina); };
                let divisao = separarTextoParaPagina(restante, medir);
                if (!divisao.parte) {
                    pagina.classList.add("painel-card-minimo");
                    divisao = separarTextoParaPagina(restante, medir);
                }
                // Mantém o progresso mesmo em uma janela temporariamente muito baixa.
                if (!divisao.parte) {
                    const caracteres = Array.from(restante);
                    divisao = { parte: caracteres[0], restante: caracteres.slice(1).join("") };
                }
                copia.lastChild.textContent = divisao.parte;
                restante = divisao.restante;
                if (restante) pagina = novaPagina();
            }
        });
    });
    return { paginas, titulos };
}

function criarNavegacaoCard(card, carrossel, nomesPaineis) {
    const originais = [...carrossel.children];
    let paineis = [...originais];
    let nomesAtuais = [...nomesPaineis];
    const consultaCelular = window.matchMedia("(max-width: 1100px) and (max-height: 600px) and (orientation: landscape) and (pointer: coarse)");
    const controles = document.createElement("div");
    controles.className = "controles-card";
    controles.setAttribute("role", "group");
    controles.setAttribute("aria-label", "Navegar pelas informações da roupa");

    const anterior = document.createElement("button");
    anterior.type = "button";
    anterior.className = "seta-card";
    anterior.textContent = "‹";
    anterior.setAttribute("aria-label", "Ver informações anteriores");
    anterior.setAttribute("aria-controls", carrossel.id);

    const indicador = document.createElement("div");
    indicador.className = "indicador-card";
    const pagina = document.createElement("span");
    pagina.className = "pagina-atual-card";
    pagina.setAttribute("role", "status");
    pagina.setAttribute("aria-live", "polite");
    pagina.setAttribute("aria-atomic", "true");
    const ajuda = document.createElement("span");
    ajuda.className = "ajuda-deslize-card";
    ajuda.textContent = "Deslize ↔";
    ajuda.setAttribute("aria-hidden", "true");
    indicador.append(pagina, ajuda);

    const proximo = document.createElement("button");
    proximo.type = "button";
    proximo.className = "seta-card";
    proximo.textContent = "›";
    proximo.setAttribute("aria-label", "Ver próximas informações");
    proximo.setAttribute("aria-controls", carrossel.id);
    controles.append(anterior, indicador, proximo);

    let indiceAtual = 0;
    let temporizador;
    let encerrado = false;
    let assinaturaLayout = "";
    let paginado = false;

    function atualizarIndice(indice) {
        indiceAtual = Math.max(0, Math.min(paineis.length - 1, indice));
        pagina.textContent = `${indiceAtual + 1} de ${paineis.length}`;
        pagina.setAttribute("aria-label", `${nomesAtuais[indiceAtual]}. ${pagina.textContent}`);
        controles.hidden = paineis.length < 2;
        anterior.disabled = indiceAtual === 0;
        proximo.disabled = indiceAtual === paineis.length - 1;
        paineis.forEach((painel, posicao) => {
            painel.classList.add("painel-card");
            painel.setAttribute("role", "group");
            painel.setAttribute("aria-roledescription", "painel");
            painel.setAttribute("aria-label", `${nomesAtuais[posicao]}, ${posicao + 1} de ${paineis.length}`);
            painel.inert = posicao !== indiceAtual;
            painel.tabIndex = posicao === indiceAtual ? 0 : -1;
            painel.setAttribute("aria-hidden", String(posicao !== indiceAtual));
        });
    }

    function navegar(indice) {
        window.clearTimeout(temporizador);
        atualizarIndice(indice);
        const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        carrossel.scrollTo({ left: indiceAtual * carrossel.clientWidth, behavior: reduzirMovimento ? "instant" : "smooth" });
    }

    anterior.addEventListener("click", () => navegar(indiceAtual - 1));
    proximo.addEventListener("click", () => navegar(indiceAtual + 1));
    carrossel.addEventListener("keydown", evento => {
        if (evento.altKey || evento.ctrlKey || evento.metaKey) return;
        const destinos = { ArrowLeft: indiceAtual - 1, ArrowRight: indiceAtual + 1, Home: 0, End: paineis.length - 1 };
        if (!(evento.key in destinos)) return;
        // Home/End continuam permitindo ler textos longos dentro do painel.
        if ((evento.key === "Home" || evento.key === "End") && evento.target !== carrossel) return;
        evento.preventDefault();
        carrossel.focus({ preventScroll: true });
        navegar(destinos[evento.key]);
    });

    // O gesto de toque e o encaixe dos painéis ficam a cargo do navegador.
    carrossel.addEventListener("scroll", () => {
        window.clearTimeout(temporizador);
        temporizador = window.setTimeout(() => {
            if (!encerrado && carrossel.clientWidth) atualizarIndice(Math.round(carrossel.scrollLeft / carrossel.clientWidth));
        }, 120);
    }, { passive: true });

    function ajustarLargura() {
        if (encerrado || card.inert) return;
        const largura = carrossel.clientWidth;
        if (!largura) {
            assinaturaLayout = "";
            return;
        }
        const altura = carrossel.clientHeight || 0;
        // Evita reconstruir centenas de páginas durante a animação do teclado.
        if (consultaCelular.matches && altura < 24) return;
        const assinatura = `${consultaCelular.matches}:${largura}:${altura}`;
        if (assinatura !== assinaturaLayout) {
            window.clearTimeout(temporizador);
            const grupoAtual = paineis[indiceAtual]?.indiceGrupoOriginal ?? indiceAtual;
            if (consultaCelular.matches) {
                const resultado = paginarPaineisCelular(carrossel, originais, nomesPaineis);
                paineis = resultado.paginas;
                nomesAtuais = resultado.titulos;
                paginado = true;
                atualizarIndice(Math.max(0, paineis.findIndex(painel => painel.indiceGrupoOriginal === grupoAtual)));
            } else if (paginado) {
                carrossel.replaceChildren(...originais);
                paineis = [...originais];
                nomesAtuais = [...nomesPaineis];
                paginado = false;
                atualizarIndice(grupoAtual);
            }
            assinaturaLayout = assinatura;
            carrossel.scrollTo({ left: indiceAtual * largura, behavior: "instant" });
        }
    }
    const observador = typeof ResizeObserver === "function" ? new ResizeObserver(ajustarLargura) : null;
    if (observador) observador.observe(carrossel);
    else window.addEventListener("resize", ajustarLargura);
    consultaCelular.addEventListener?.("change", ajustarLargura);
    card.atualizarPaineisCelular = ajustarLargura;

    card.limparNavegacao = () => {
        encerrado = true;
        window.clearTimeout(temporizador);
        if (observador) observador.disconnect();
        else window.removeEventListener("resize", ajustarLargura);
        consultaCelular.removeEventListener?.("change", ajustarLargura);
        delete card.atualizarPaineisCelular;
    };
    atualizarIndice(0);
    return controles;
}

function criarGrupoCard(titulo) {
    const grupo = document.createElement("section");
    grupo.className = "grupo-informacoes-card";
    const cabecalho = document.createElement("h4");
    cabecalho.textContent = titulo;
    grupo.appendChild(cabecalho);
    return grupo;
}

function configurarCarrosselLista({ trilho, controles, anterior, proximo, indicador, ajuda, nome }) {
    trilho.limparCarrosselLista?.();
    // A mesma condição está no CSS; computadores e tablets grandes mantêm a grade.
    const consulta = window.matchMedia("(max-width: 1100px) and (max-height: 600px) and (orientation: landscape) and (pointer: coarse)");
    const atributosOriginais = new Map(["role", "aria-roledescription", "aria-label", "tabindex"]
        .map(atributo => [atributo, trilho.getAttribute(atributo)]));
    let cards = [];
    let indiceAtual = 0;
    let ativo = false;
    let encerrado = false;
    let temporizador;
    let larguraAnterior = 0;

    function restaurarAtributos() {
        atributosOriginais.forEach((valor, atributo) => {
            if (valor === null) trilho.removeAttribute(atributo);
            else trilho.setAttribute(atributo, valor);
        });
    }

    function atualizarIndice(indice) {
        indiceAtual = Math.max(0, Math.min(cards.length - 1, indice));
        indicador.textContent = cards.length ? `Roupa ${indiceAtual + 1} de ${cards.length}` : "";
        anterior.disabled = !ativo || indiceAtual === 0;
        proximo.disabled = !ativo || indiceAtual === cards.length - 1;
        cards.forEach((card, posicao) => {
            card.inert = ativo && posicao !== indiceAtual;
            if (ativo) card.setAttribute("aria-hidden", String(posicao !== indiceAtual));
            else card.removeAttribute("aria-hidden");
            if (!ativo || posicao === indiceAtual) card.atualizarPaineisCelular?.();
        });
    }

    function centralizarCard(comportamento) {
        const card = cards[indiceAtual];
        if (!ativo || !card || !trilho.clientWidth) return;
        const caixaTrilho = trilho.getBoundingClientRect();
        const caixaCard = card.getBoundingClientRect();
        const deslocamento = caixaCard.left + caixaCard.width / 2 - caixaTrilho.left - trilho.clientWidth / 2;
        trilho.scrollTo({ left: Math.max(0, trilho.scrollLeft + deslocamento), behavior: comportamento });
    }

    function ajustarLargura() {
        if (!ativo || encerrado) return;
        const largura = trilho.clientWidth;
        if (!largura) {
            larguraAnterior = 0;
            return;
        }
        if (largura !== larguraAnterior) {
            window.clearTimeout(temporizador);
            larguraAnterior = largura;
            centralizarCard("instant");
        }
    }

    function atualizarLista() {
        if (encerrado) return;
        window.clearTimeout(temporizador);
        const cardAtual = cards[indiceAtual];
        const estavaAtivo = ativo;
        cards = [...trilho.children].filter(card => card.classList.contains("roupa-item"));
        indiceAtual = Math.max(0, cards.indexOf(cardAtual));
        ativo = consulta.matches && cards.length > 1;
        controles.hidden = !ativo;
        ajuda.hidden = !ativo;
        if (ativo) {
            trilho.setAttribute("role", "region");
            trilho.setAttribute("aria-roledescription", "carrossel");
            trilho.setAttribute("aria-label", nome);
            trilho.setAttribute("tabindex", "0");
        } else {
            restaurarAtributos();
            if (estavaAtivo) trilho.scrollTo({ left: 0, behavior: "instant" });
        }
        atualizarIndice(indiceAtual);
        larguraAnterior = 0;
        ajustarLargura();
    }

    function navegar(indice) {
        if (!ativo) return;
        window.clearTimeout(temporizador);
        atualizarIndice(indice);
        const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        centralizarCard(reduzirMovimento ? "instant" : "smooth");
    }

    function aoRolar() {
        if (!ativo) return;
        window.clearTimeout(temporizador);
        temporizador = window.setTimeout(() => {
            if (encerrado || !ativo || !trilho.clientWidth) return;
            const centro = trilho.getBoundingClientRect().left + trilho.clientWidth / 2;
            let indiceMaisProximo = 0;
            let menorDistancia = Infinity;
            cards.forEach((card, indice) => {
                const caixa = card.getBoundingClientRect();
                const distancia = Math.abs(caixa.left + caixa.width / 2 - centro);
                if (distancia < menorDistancia) {
                    menorDistancia = distancia;
                    indiceMaisProximo = indice;
                }
            });
            atualizarIndice(indiceMaisProximo);
        }, 150);
    }

    function aoUsarTeclado(evento) {
        // As teclas dos painéis internos pertencem ao próprio card.
        if (!ativo || evento.target !== trilho || evento.altKey || evento.ctrlKey || evento.metaKey) return;
        const destinos = { ArrowLeft: indiceAtual - 1, ArrowRight: indiceAtual + 1, Home: 0, End: cards.length - 1 };
        if (!(evento.key in destinos)) return;
        evento.preventDefault();
        navegar(destinos[evento.key]);
    }

    const verAnterior = () => navegar(indiceAtual - 1);
    const verProximo = () => navegar(indiceAtual + 1);
    anterior.addEventListener("click", verAnterior);
    proximo.addEventListener("click", verProximo);
    trilho.addEventListener("scroll", aoRolar, { passive: true });
    trilho.addEventListener("keydown", aoUsarTeclado);
    consulta.addEventListener("change", atualizarLista);
    const observador = typeof ResizeObserver === "function" ? new ResizeObserver(ajustarLargura) : null;
    if (observador) observador.observe(trilho);
    else window.addEventListener("resize", ajustarLargura);

    function encerrar() {
        encerrado = true;
        window.clearTimeout(temporizador);
        if (observador) observador.disconnect();
        else window.removeEventListener("resize", ajustarLargura);
        consulta.removeEventListener("change", atualizarLista);
        anterior.removeEventListener("click", verAnterior);
        proximo.removeEventListener("click", verProximo);
        trilho.removeEventListener("scroll", aoRolar);
        trilho.removeEventListener("keydown", aoUsarTeclado);
        ativo = false;
        atualizarIndice(indiceAtual);
        controles.hidden = true;
        ajuda.hidden = true;
        restaurarAtributos();
        delete trilho.atualizarCarrosselLista;
        delete trilho.limparCarrosselLista;
    }
    trilho.atualizarCarrosselLista = atualizarLista;
    trilho.limparCarrosselLista = encerrar;
    atualizarLista();
    return encerrar;
}

function obterDadosImagem(valor) {
    let url;
    try {
        url = new URL(String(valor || "").trim());
    } catch {
        return { fontes: [], link: "", drive: false };
    }
    if (!/^https?:$/.test(url.protocol)) return { fontes: [], link: "", drive: false };

    const drive = ["drive.google.com", "www.drive.google.com", "docs.google.com", "drive.usercontent.google.com"].includes(url.hostname);
    if (!drive) return { fontes: [url.href], link: url.href, drive: false };

    const caminho = url.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)(?:\/|$)/);
    const id = caminho?.[1] || (/^\/(uc|open|thumbnail|download)\/?$/.test(url.pathname) ? url.searchParams.get("id") : "");
    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) return { fontes: [], link: url.href, drive: true };

    const miniatura = new URL("https://drive.google.com/thumbnail");
    miniatura.searchParams.set("id", id);
    miniatura.searchParams.set("sz", "w1200");
    const alternativa = new URL("https://drive.google.com/uc");
    alternativa.searchParams.set("export", "view");
    alternativa.searchParams.set("id", id);
    const link = new URL(`https://drive.google.com/file/d/${id}/view`);
    const chave = url.searchParams.get("resourcekey");
    if (chave) [miniatura, alternativa, link].forEach(endereco => endereco.searchParams.set("resourcekey", chave));
    return { fontes: [miniatura.href, alternativa.href], link: link.href, drive: true };
}

function carregarImagemComAlternativas(imagem, fontes, aoFalhar) {
    let indice = 0;
    imagem.onerror = null;
    imagem.referrerPolicy = "no-referrer";
    if (!fontes.length) {
        imagem.removeAttribute("src");
        aoFalhar();
        return;
    }
    imagem.onerror = () => {
        indice++;
        if (indice < fontes.length) imagem.src = fontes[indice];
        else {
            imagem.onerror = null;
            aoFalhar();
        }
    };
    imagem.src = fontes[0];
}

function criarLinkImagem(dados) {
    const link = document.createElement("a");
    link.className = "link-imagem";
    link.href = dados.link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = dados.drive ? "Abrir foto no Drive" : "Abrir imagem";
    return link;
}

function adicionarImagemCard(destino, valor, tipoRoupa) {
    const capa = document.createElement("div");
    capa.className = "capa-imagem-card";
    const dados = obterDadosImagem(valor);
    if (dados.fontes.length) {
        const imagem = document.createElement("img");
        imagem.className = "roupa-imagem";
        imagem.alt = `Imagem de ${tipoRoupa || "roupa não declarada"}`;
        imagem.loading = "lazy";
        carregarImagemComAlternativas(imagem, dados.fontes, () => {
            const indisponivel = document.createElement("span");
            indisponivel.className = "mensagem-imagem-card";
            indisponivel.textContent = "Não foi possível exibir a foto.";
            capa.replaceChildren(indisponivel, criarLinkImagem(dados));
        });
        capa.appendChild(imagem);
        const abrirFoto = criarLinkImagem(dados);
        abrirFoto.className = "link-imagem abrir-foto-registro";
        abrirFoto.title = `Abrir foto de ${tipoRoupa || "roupa não declarada"}`;
        capa.appendChild(abrirFoto);
    } else {
        const descricao = document.createElement("span");
        descricao.className = "mensagem-imagem-card";
        descricao.textContent = String(valor || "").trim() ? "Imagem indisponível" : "Imagem não declarada";
        capa.appendChild(descricao);
        if (dados.link) capa.appendChild(criarLinkImagem(dados));
    }
    destino.appendChild(capa);
}

function adicionarTextoCard(destino, rotulo, valor, classe = "") {
    const paragrafo = document.createElement("p");
    if (classe) paragrafo.className = classe;
    const destaque = document.createElement("strong");
    destaque.textContent = `${rotulo}: `;
    paragrafo.append(destaque, document.createTextNode(String(valor || "").trim() || "não declarada"));
    destino.appendChild(paragrafo);
}

function iniciarEdicao(roupa) {
    roupaEmEdicao = roupa.id;
    Object.entries(campos).forEach(([chave, campo]) => {
        campo.value = (chave === "tipo" ? roupa.tipo || roupa.nome : roupa[chave]) || "";
    });
    atualizarCamposPosse();
    campos.telefone.value = formatarTelefone(campos.telefone.value);
    Object.values(campos).forEach(atualizarValidadeCampo);
    definirImagem(roupa.imagens || "");
    interfaceRoupa.prepararEdicao();
    interfaceRoupa.mostrarEdicao();
    interfaceRoupa.focarTipo();
}

function limparFormulario() {
    formRoupa.reset();
    atualizarCamposPosse();
    definirImagem("");
    roupaEmEdicao = null;
    interfaceRoupa.prepararNovoCadastro();
}

async function salvarRoupa(evento) {
    evento.preventDefault();
    if (!validarFormularioCompleto()) return;
    if (!API_CONFIGURADA) {
        interfaceRoupa.mostrarStatus("Configure e publique o Apps Script para gravar alterações na planilha.", true);
        return;
    }
    interfaceRoupa.fecharTeclado();
    const dados = Object.fromEntries(Object.entries(campos).map(([chave, campo]) => [chave, campo.value.trim()]));
    dados.imagens = imagemAtual;
    await executarAcao(roupaEmEdicao ? "update" : "create", dados, roupaEmEdicao);
}

function formatarTelefone(valor) {
    const digitos = String(valor || "").replace(/\D/g, "").slice(0, 11);
    if (digitos.length <= 2) return digitos ? `(${digitos}` : "";
    const numero = digitos.slice(2);
    const tamanhoPrefixo = numero.length > 8 ? 5 : 4;
    const prefixo = numero.slice(0, tamanhoPrefixo);
    const sufixo = numero.slice(tamanhoPrefixo);
    return `(${digitos.slice(0, 2)}) ${prefixo}${sufixo ? `-${sufixo}` : ""}`;
}

function atualizarValidadeCampo(campo) {
    let mensagem = "";
    if (campo.required && !campo.value.trim()) {
        mensagem = "Preencha este campo.";
    } else if (campo === campos.telefone && !/^\d{10,11}$/.test(campo.value.replace(/\D/g, ""))) {
        mensagem = "Informe o DDD e um telefone com 10 ou 11 números.";
    }
    campo.setCustomValidity(mensagem);
}

function atualizarCamposPosse() {
    const tipoPosse = normalizarCabecalho(campos.tipoPosse.value);
    const disponivel = tipoPosse === normalizarCabecalho("Disponível");
    const emprestada = tipoPosse.startsWith("emprestimo");
    camposResponsavelRoupa.hidden = !emprestada;
    Object.values({
        responsavel: campos.responsavel,
        cpf: campos.cpf,
        telefone: campos.telefone,
        email: campos.email,
        endereco: campos.endereco
    }).forEach(campo => {
        campo.disabled = !emprestada;
        if (!emprestada) campo.value = "";
    });
    campos.duracaoPosse.disabled = !emprestada;
    if (disponivel) campos.duracaoPosse.value = "";
    atualizarValidadeCampo(campos.duracaoPosse);
    interfaceRoupa.atualizarPaginacaoFormulario();
}

function validarCampos(etapa) {
    const camposEtapa = [...etapa.querySelectorAll("input, select, textarea")];
    camposEtapa.forEach(atualizarValidadeCampo);
    const campoInvalido = camposEtapa.find(campo => !campo.checkValidity());
    if (!campoInvalido) return true;
    campoInvalido.reportValidity();
    campoInvalido.focus();
    return false;
}

function validarFormularioCompleto() {
    const etapas = [...formRoupa.querySelectorAll(".etapa-formulario")];
    const etapaAtual = Number(formRoupa.querySelector(".etapa-formulario:not([hidden])").dataset.etapa);
    etapas.forEach(etapa => {
        etapa.disabled = false;
        [...etapa.querySelectorAll("input, select, textarea")].forEach(atualizarValidadeCampo);
    });
    const campoInvalido = etapas
        .flatMap(etapa => [...etapa.querySelectorAll("input, select, textarea")])
        .find(campo => !campo.checkValidity());
    if (campoInvalido) {
        const etapaInvalida = campoInvalido.closest(".etapa-formulario");
        interfaceRoupa.mostrarEtapa(Number(etapaInvalida.dataset.etapa));
        campoInvalido.reportValidity();
        campoInvalido.focus();
        return false;
    }
    interfaceRoupa.mostrarEtapa(etapaAtual, true);
    return true;
}

async function abrirCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
        interfaceRoupa.mostrarStatus("A câmera não está disponível neste navegador. Envie uma imagem do dispositivo.", true);
        return;
    }
    try {
        fluxoCamera = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: "environment" } }
        });
        videoCamera.srcObject = fluxoCamera;
        dialogoCamera.showModal();
        await videoCamera.play();
    } catch (erro) {
        if (dialogoCamera.open) dialogoCamera.close();
        else fecharCamera();
        interfaceRoupa.mostrarStatus(`Não foi possível abrir a câmera: ${erro.message || "verifique a permissão do navegador."}`, true);
    }
}

async function capturarImagem() {
    if (!videoCamera.videoWidth || !videoCamera.videoHeight) {
        interfaceRoupa.mostrarStatus("A câmera ainda está inicializando. Tente novamente em instantes.", true);
        return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = videoCamera.videoWidth;
    canvas.height = videoCamera.videoHeight;
    canvas.getContext("2d").drawImage(videoCamera, 0, 0);
    const arquivo = await new Promise(resolve => canvas.toBlob(blob => resolve(
        blob ? new File([blob], "foto-roupa.jpg", { type: "image/jpeg" }) : null
    ), "image/jpeg", 0.85));
    if (!arquivo) {
        interfaceRoupa.mostrarStatus("Não foi possível processar a foto capturada.", true);
        return;
    }
    try {
        await definirImagem(await prepararImagem(arquivo));
        dialogoCamera.close();
    } catch (erro) {
        interfaceRoupa.mostrarStatus(erro.message, true);
    }
}

function fecharCamera() {
    fluxoCamera?.getTracks().forEach(track => track.stop());
    fluxoCamera = null;
    videoCamera.srcObject = null;
}

async function prepararImagem(arquivo) {
    if (!arquivo.type.startsWith("image/")) throw new Error("Selecione um arquivo de imagem.");
    if (arquivo.size > TAMANHO_MAXIMO_ARQUIVO) throw new Error("A imagem deve ter no máximo 20 MB.");

    let imagem;
    try {
        imagem = await createImageBitmap(arquivo);
    } catch {
        throw new Error("Não foi possível abrir essa imagem. Escolha outro arquivo.");
    }

    const escala = Math.min(1, 1600 / Math.max(imagem.width, imagem.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(imagem.width * escala));
    canvas.height = Math.max(1, Math.round(imagem.height * escala));
    const contexto = canvas.getContext("2d");
    contexto.fillStyle = "#fff";
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
    imagem.close();

    let dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    if (dataUrl.length > TAMANHO_MAXIMO_IMAGEM) dataUrl = canvas.toDataURL("image/jpeg", 0.65);
    if (dataUrl.length > TAMANHO_MAXIMO_IMAGEM) {
        throw new Error("A imagem ainda ficou muito grande após a compressão. Escolha uma imagem menor.");
    }
    return dataUrl;
}

function definirImagem(valor) {
    valor = String(valor || "").trim();
    imagemAtual = valor;
    previaImagem.hidden = !valor;
    btRemoverImagem.hidden = !valor;
    statusImagem.textContent = valor ? "Imagem pronta para salvar." : "Nenhuma imagem selecionada.";
    if (valor) {
        const dados = obterDadosImagem(valor);
        const fontes = /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(valor) ? [valor] : dados.fontes;
        carregarImagemComAlternativas(previaImagem, fontes, () => {
            previaImagem.hidden = true;
            statusImagem.textContent = "Não foi possível exibir a imagem atual.";
            if (dados.link) statusImagem.append(" ", criarLinkImagem(dados));
        });
    } else {
        previaImagem.removeAttribute("src");
        previaImagem.onerror = null;
    }
}

function removerImagem() {
    definirImagem("");
}

async function excluirRoupa(roupa) {
    if (!confirm(`Excluir "${roupa.tipo || roupa.nome || "roupa não declarada"}" da planilha? Essa ação não pode ser desfeita.`)) return;
    await executarAcao("delete", null, roupa.id);
}

function mensagemDoIframe(origem, iframeAlvo) {
    try {
        while (origem) {
            if (origem === iframeAlvo) return true;
            const pai = origem.parent;
            if (pai === origem) break;
            origem = pai;
        }
    } catch {
        return false;
    }
    return false;
}

function enviarAcaoAppsScript(acao, dados, id) {
    return new Promise((resolve, reject) => {
        const requestId = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const iframe = document.createElement("iframe");
        iframe.name = `apps_script_${requestId}`;
        iframe.hidden = true;
        const formulario = document.createElement("form");
        formulario.method = "POST";
        formulario.action = URL_API_PLANILHA;
        formulario.target = iframe.name;
        formulario.hidden = true;
        formulario.acceptCharset = "UTF-8";

        const parametros = {
            action: acao,
            id: id || "",
            requestId,
            origemResposta: window.location.origin,
            payload: JSON.stringify(dados || {})
        };
        Object.entries(parametros).forEach(([nome, valor]) => {
            const entrada = document.createElement("input");
            entrada.type = "hidden";
            entrada.name = nome;
            entrada.value = valor;
            formulario.appendChild(entrada);
        });

        let finalizado = false;
        const timeout = window.setTimeout(() => finalizar(new Error("Tempo esgotado ao salvar. Clique em Lista para conferir o resultado antes de tentar novamente.")), 90000);
        function finalizar(erro, resultado) {
            if (finalizado) return;
            finalizado = true;
            window.clearTimeout(timeout);
            window.removeEventListener("message", aoReceberResposta);
            formulario.remove();
            iframe.remove();
            if (erro) reject(erro);
            else if (!resultado.ok) reject(new Error(resultado.error || "O Apps Script recusou a operação."));
            else resolve(resultado);
        }
        function aoReceberResposta(evento) {
            const origemGoogle = /^https:\/\/(?:script\.google\.com|[a-z0-9-]+\.googleusercontent\.com)$/.test(evento.origin);
            if (!origemGoogle || evento.data?.requestId !== requestId || typeof evento.data?.ok !== "boolean" ||
                !mensagemDoIframe(evento.source, iframe.contentWindow)) return;
            finalizar(null, evento.data);
        }

        try {
            window.addEventListener("message", aoReceberResposta);
            document.body.append(iframe, formulario);
            formulario.submit();
        } catch {
            finalizar(new Error("Não foi possível enviar a alteração ao Apps Script. Tente novamente."));
        }
    });
}

async function executarAcao(acao, dados, id) {
    btSalvarRoupa.disabled = true;
    interfaceRoupa.mostrarStatus("Salvando alteração na planilha...");
    try {
        const resultado = await enviarAcaoAppsScript(acao, dados, id);
        const avisos = Array.isArray(resultado.avisos) ? resultado.avisos.filter(aviso => typeof aviso === "string") : [];
        limparFormulario();
        interfaceRoupa.mostrarLista();
        const atualizou = await carregarDados(true);
        let mensagem = atualizou ? "Alteração salva na planilha." :
            "Alteração salva na planilha, mas não foi possível recarregar a lista. Clique em Lista para atualizar.";
        if (avisos.length) mensagem += " " + avisos.join(" ");
        interfaceRoupa.mostrarStatus(mensagem, !atualizou || avisos.length > 0);
    } catch (erro) {
        interfaceRoupa.mostrarStatus(erro.message || "Não foi possível salvar na planilha.", true);
    } finally {
        btSalvarRoupa.disabled = false;
    }
}

adicionarCampoDefinicaoClasse();

configurarCarrosselLista({
    trilho: outLista,
    controles: document.getElementById("navegacaoLista"),
    anterior: document.getElementById("btRoupaAnterior"),
    proximo: document.getElementById("btRoupaProxima"),
    indicador: document.getElementById("indicadorLista"),
    ajuda: document.getElementById("ajudaCarrosselLista"),
    nome: "Roupas cadastradas"
});
configurarCarrosselLista({
    trilho: outResultadoBusca,
    controles: document.getElementById("navegacaoResultado"),
    anterior: document.getElementById("btResultadoAnterior"),
    proximo: document.getElementById("btResultadoProximo"),
    indicador: document.getElementById("indicadorResultado"),
    ajuda: document.getElementById("ajudaCarrosselResultado"),
    nome: "Roupas encontradas na pesquisa"
});

function abrirAcervoInicial() {
    interfaceRoupa.mostrarLista();
    carregarDados();
}

function inicializarAplicacao() {
    try {
        cbPularInicio.checked = localStorage.getItem(CHAVE_PULAR_INICIO) === "true";
    } catch (erro) {
        console.error("Não foi possível carregar a preferência de início.", erro);
    }

    carregarClasses(false);
    if (cbPularInicio.checked) abrirAcervoInicial();
    else interfaceRoupa.mostrarInicio();
}

inicializarAplicacao();
carregarClasses(false);
