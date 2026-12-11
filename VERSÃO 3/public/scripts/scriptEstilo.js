const interfaceRoupa = (() => {
	const botaoTemas = document.getElementById("btTemas");
	const opcoesTema = document.getElementById("opcoesTema");
	const botoesTema = [...opcoesTema.querySelectorAll("[data-tema]")];
	const chaveTema = "acervo-roupas-tema";
	const temasDisponiveis = new Set(botoesTema.map(botao => botao.dataset.tema));
	const textoStatusAplicacao = document.getElementById("textoStatusAplicacao");
	const secaoInicio = document.getElementById("secaoInicio");
	const navegacaoPrincipal = document.querySelector(".acoes-principais");
	const tituloFormulario = document.getElementById("tituloFormulario");
	const btSalvarRoupa = document.getElementById("btSalvarRoupa");
	const btCancelarEdicao = document.getElementById("btCancelarEdicao");
	const formRoupa = document.getElementById("formRoupa");
	const secaoLista = document.getElementById("secaoLista");
	const secaoPesquisa = document.getElementById("secaoPesquisa");
	const secaoClasses = document.getElementById("secaoClasses");
	const formRegistroClasse = document.getElementById("formRegistroClasse");
	const secaoListaClasse = document.getElementById("secaoListaClasse");
	const campoTipo = document.getElementById("inTipoRoupa");
	const indicadorEtapa = document.getElementById("indicadorEtapa");
	const etapasFormulario = [...document.querySelectorAll(".etapa-formulario")];
	const indicadoresEtapa = [...document.querySelectorAll("[data-indicador-etapa]")];
	const btEtapaAnterior = document.getElementById("btEtapaAnterior");
	const btProximaEtapa = document.getElementById("btProximaEtapa");
	const btReverFiltros = document.getElementById("btReverFiltros");
	const consultaCelular = window.matchMedia("(max-width: 1100px) and (max-height: 600px) and (orientation: landscape) and (pointer: coarse)");
	const navegacao = {
		inicio: document.getElementById("btInicio"),
		lista: document.getElementById("btVerLista"),
		pesquisa: document.getElementById("btPesquisar"),
		formulario: document.getElementById("btAdicionar"),
		classes: document.getElementById("btGerenciarClasses")
	};
	let etapaAtual = 1;
	let paginaFormulario = 0;
	let paginaFocada = null;
	let visaoPesquisa = "filtros";
	let temporizadorCampo;
	let temporizadorAviso;

	function aplicarTema(tema) {
		const temaValido = temasDisponiveis.has(tema) ? tema : "claro";
		document.documentElement.dataset.tema = temaValido;
		botoesTema.forEach(botao => {
			botao.setAttribute("aria-pressed", String(botao.dataset.tema === temaValido));
		});
	}

	function fecharOpcoesTema(devolverFoco = false) {
		opcoesTema.hidden = true;
		botaoTemas.setAttribute("aria-expanded", "false");
		if (devolverFoco) botaoTemas.focus();
	}

	function definirTema(tema) {
		if (!temasDisponiveis.has(tema)) return;
		aplicarTema(tema);
		try {
			localStorage.setItem(chaveTema, tema);
		} catch (erro) {
			console.error("Não foi possível salvar a preferência de tema.", erro);
		}
		fecharOpcoesTema(true);
	}

	botaoTemas.addEventListener("click", () => {
		const aberto = botaoTemas.getAttribute("aria-expanded") === "true";
		opcoesTema.hidden = aberto;
		botaoTemas.setAttribute("aria-expanded", String(!aberto));
	});
	botoesTema.forEach(botao => {
		botao.addEventListener("click", () => definirTema(botao.dataset.tema));
	});
	document.addEventListener("click", evento => {
		if (!evento.target.closest(".seletor-tema")) fecharOpcoesTema();
	});
	document.addEventListener("keydown", evento => {
		if (evento.key === "Escape" && !opcoesTema.hidden) fecharOpcoesTema(true);
	});
	window.addEventListener("storage", evento => {
		if (evento.key !== chaveTema) return;
		aplicarTema(evento.newValue);
	});
	try {
		aplicarTema(localStorage.getItem(chaveTema));
	} catch (erro) {
		console.error("Não foi possível carregar a preferência de tema.", erro);
		aplicarTema("claro");
	}

	function mostrarModo(modo) {
		fecharTeclado();
		document.body.dataset.modo = modo;
		const resumoAcervo = document.getElementById("resumoAcervo");
		resumoAcervo.hidden = document.body.dataset.classe !== "roupas" || !["lista", "pesquisa"].includes(modo);
		const nomesPagina = {
			inicio: "Início", lista: "Registros", pesquisa: "Pesquisa", formulario: "Novo cadastro", edicao: "Editar cadastro",
			classes: "Classes do acervo", "lista-classe": "Registros", "formulario-classe": "Cadastro"
		};
		document.getElementById("localPagina").textContent = nomesPagina[modo] || "Registros";
		document.body.classList.toggle("modo-ativo", modo !== "inicio");
		secaoInicio.hidden = modo !== "inicio";
		navegacaoPrincipal.hidden = modo === "inicio";
		formRoupa.hidden = modo !== "formulario" && modo !== "edicao";
		formRegistroClasse.hidden = modo !== "formulario-classe";
		secaoLista.hidden = modo !== "lista";
		secaoPesquisa.hidden = modo !== "pesquisa";
		secaoClasses.hidden = modo !== "classes";
		secaoListaClasse.hidden = modo !== "lista-classe";
		atualizarPaginacaoFormulario();
		const listaVisivel = modo === "lista" ? "outLista" :
			modo === "pesquisa" ? "outResultadoBusca" : modo === "lista-classe" ? "outListaClasse" : null;
		if (listaVisivel) document.getElementById(listaVisivel).atualizarCarrosselLista?.();
		const destinoAtual = modo === "edicao" || modo === "formulario-classe" ? "formulario" :
			modo === "lista-classe" ? "lista" : modo === "classes" ? "classes" : modo;
		Object.entries(navegacao).forEach(([destino, botao]) => {
			if (destino === destinoAtual) botao.setAttribute("aria-current", "page");
			else botao.removeAttribute("aria-current");
		});
	}

	function mostrarEtapa(etapa, ultimaPagina = false) {
		etapaAtual = etapa;
		paginaFormulario = ultimaPagina ? Infinity : 0;
		paginaFocada = null;
		etapasFormulario.forEach(item => {
			const etapaInativa = Number(item.dataset.etapa) !== etapa;
			item.hidden = etapaInativa;
			item.disabled = etapaInativa;
		});
		indicadoresEtapa.forEach(item => {
			if (Number(item.dataset.indicadorEtapa) === etapa) item.setAttribute("aria-current", "step");
			else item.removeAttribute("aria-current");
		});
		atualizarPaginacaoFormulario();
	}

	function paginasFormulario() {
		const etapa = etapasFormulario.find(item => Number(item.dataset.etapa) === etapaAtual);
		return [...etapa.querySelectorAll(".campo-formulario")].filter(pagina =>
			!pagina.closest("[hidden]") && [...pagina.querySelectorAll("input, select, textarea")].some(campo => !campo.disabled));
	}

	function atualizarPaginacaoFormulario(centralizar = true) {
		const paginas = consultaCelular.matches ? paginasFormulario() : [];
		const indiceFocado = paginas.indexOf(paginaFocada);
		paginaFormulario = indiceFocado >= 0 ? indiceFocado : Math.max(0, Math.min(paginas.length - 1, paginaFormulario));
		const ultimaPagina = !consultaCelular.matches || paginaFormulario === paginas.length - 1 || !paginas.length;
		indicadorEtapa.textContent = `Etapa ${etapaAtual} de ${etapasFormulario.length}` +
			(consultaCelular.matches && paginas.length ? ` · Campo ${paginaFormulario + 1} de ${paginas.length}` : "");
		btEtapaAnterior.hidden = etapaAtual === 1 && (!consultaCelular.matches || paginaFormulario === 0);
		btProximaEtapa.hidden = etapaAtual === etapasFormulario.length && ultimaPagina;
		btSalvarRoupa.hidden = etapaAtual !== etapasFormulario.length || !ultimaPagina;
		if (consultaCelular.matches && centralizar && !formRoupa.hidden) {
			const area = etapasFormulario.find(item => Number(item.dataset.etapa) === etapaAtual).querySelector(".campos-formulario");
			if (area.clientWidth) area.scrollTo({ left: paginaFormulario * area.clientWidth, behavior: "instant" });
		}
	}

	function mudarPaginaFormulario(direcao) {
		if (!consultaCelular.matches) return false;
		const paginas = paginasFormulario();
		const proxima = paginaFormulario + direcao;
		if (proxima < 0 || proxima >= paginas.length) return false;
		paginaFormulario = proxima;
		paginaFocada = paginas[proxima];
		atualizarPaginacaoFormulario();
		return true;
	}

	function mostrarVisaoPesquisa(visao) {
		visaoPesquisa = visao;
		secaoPesquisa.dataset.visao = visao;
		btReverFiltros.hidden = !consultaCelular.matches || visao !== "resultados";
		if (visao === "resultados") document.getElementById("outResultadoBusca").atualizarCarrosselLista?.();
	}

	function fecharTeclado() {
		if (consultaCelular.matches && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) document.activeElement.blur();
	}

	btReverFiltros.addEventListener("click", () => mostrarVisaoPesquisa("filtros"));
	formRoupa.addEventListener("focusin", evento => {
		if (!consultaCelular.matches) return;
		const pagina = evento.target.closest(".campo-formulario");
		if (!pagina) return;
		paginaFocada = pagina;
		atualizarPaginacaoFormulario();
	});
	etapasFormulario.forEach(etapa => {
		const area = etapa.querySelector(".campos-formulario");
		area.addEventListener("scroll", () => {
			if (!consultaCelular.matches || etapa.hidden || !area.clientWidth) return;
			window.clearTimeout(temporizadorCampo);
			temporizadorCampo = window.setTimeout(() => {
				const paginas = paginasFormulario();
				paginaFormulario = Math.max(0, Math.min(paginas.length - 1, Math.round(area.scrollLeft / area.clientWidth)));
				paginaFocada = paginas[paginaFormulario];
				atualizarPaginacaoFormulario(false);
			}, 120);
		}, { passive: true });
	});
	consultaCelular.addEventListener("change", () => {
		atualizarPaginacaoFormulario();
		mostrarVisaoPesquisa(visaoPesquisa);
	});
	mostrarVisaoPesquisa("filtros");
	configurarAlturaCelular(consultaCelular, () => atualizarPaginacaoFormulario());

	return {
		mostrarFormulario() {
			mostrarModo("formulario");
		},
		mostrarLista() {
			mostrarModo("lista");
		},
		mostrarPesquisa() {
			mostrarVisaoPesquisa("filtros");
			mostrarModo("pesquisa");
		},
		mostrarClasses() {
			mostrarModo("classes");
		},
		mostrarListaClasse() {
			mostrarModo("lista-classe");
		},
		mostrarFormularioClasse() {
			mostrarModo("formulario-classe");
		},
		mostrarInicio() {
			mostrarModo("inicio");
		},
		mostrarEtapa,
		atualizarPaginacaoFormulario,
		avancarPaginaFormulario: () => mudarPaginaFormulario(1),
		voltarPaginaFormulario: () => mudarPaginaFormulario(-1),
		obterAreaValidacaoAtual: () => consultaCelular.matches ? paginasFormulario()[paginaFormulario] : null,
		mostrarResultadosPesquisa: () => mostrarVisaoPesquisa("resultados"),
		mostrarFiltrosPesquisa: () => mostrarVisaoPesquisa("filtros"),
		fecharTeclado,
		mostrarEdicao() {
			mostrarModo("edicao");
		},
		mostrarStatus(mensagem, erro = false) {
			textoStatusAplicacao.textContent = mensagem;
			window.clearTimeout(temporizadorAviso);
        if (erro && document.getElementById("conta")?.open !== true) {
				fecharTeclado();
				// Consolida erros encadeados na mesma operação em uma única mensagem.
				temporizadorAviso = window.setTimeout(() => window.alert(mensagem), 0);
			}
		},
		prepararNovoCadastro() {
			tituloFormulario.textContent = "Nova roupa";
			btSalvarRoupa.textContent = "Salvar roupa";
			btCancelarEdicao.hidden = false;
			mostrarEtapa(1);
		},
		prepararEdicao() {
			tituloFormulario.textContent = "Editar roupa";
			btSalvarRoupa.textContent = "Salvar alterações";
			btCancelarEdicao.hidden = false;
			mostrarEtapa(1);
		},
		focarTipo() {
			if (consultaCelular.matches) {
				atualizarPaginacaoFormulario();
				return;
			}
			const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
			formRoupa.scrollIntoView({ behavior: reduzirMovimento ? "instant" : "smooth", block: "start" });
			// No celular, o teclado só abre quando a pessoa toca em um campo.
			if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) campoTipo.focus({ preventScroll: true });
		}
	};
})();

function configurarAlturaCelular(consulta, aoAjustar) {
    const raiz = document.documentElement;
    const visual = window.visualViewport;
    let alturaReferencia = 0;
    let frame = 0;

    function ajustar() {
        if (!consulta.matches) {
            raiz.style.removeProperty("--altura-tela-celular");
            raiz.style.removeProperty("--deslocamento-tela-celular");
            document.body.classList.remove("teclado-celular");
            document.body.classList.remove("tela-baixa-celular");
            alturaReferencia = 0;
            aoAjustar();
            return;
        }
        const ampliado = visual && visual.scale !== 1;
        const altura = ampliado ? window.innerHeight : (visual?.height || window.innerHeight);
        if (!altura) return;
        if (!alturaReferencia) alturaReferencia = Math.max(altura, window.innerHeight);
        const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
        const tecladoAberto = !ampliado && altura < alturaReferencia * 0.75 && alturaReferencia - altura > 70 &&
            (digitando || document.body.classList.contains("teclado-celular"));
        if (!tecladoAberto) alturaReferencia = altura;
        raiz.style.setProperty("--altura-tela-celular", `${Math.floor(altura)}px`);
        raiz.style.setProperty("--deslocamento-tela-celular", `${ampliado ? 0 : Math.max(0, visual?.offsetTop || 0)}px`);
        document.body.classList.toggle("teclado-celular", tecladoAberto);
        document.body.classList.toggle("tela-baixa-celular", altura < 280);
        aoAjustar();
    }

    function agendar() {
        if (frame) return;
        frame = window.requestAnimationFrame(() => { frame = 0; ajustar(); });
    }
    window.addEventListener("resize", agendar);
    visual?.addEventListener("resize", agendar);
    visual?.addEventListener("scroll", agendar);
    consulta.addEventListener("change", agendar);
    ajustar();
    return () => {
        window.cancelAnimationFrame(frame);
        window.removeEventListener("resize", agendar);
        visual?.removeEventListener("resize", agendar);
        visual?.removeEventListener("scroll", agendar);
        consulta.removeEventListener("change", agendar);
        raiz.style.removeProperty("--altura-tela-celular");
        raiz.style.removeProperty("--deslocamento-tela-celular");
        document.body.classList.remove("teclado-celular");
        document.body.classList.remove("tela-baixa-celular");
    };
}
