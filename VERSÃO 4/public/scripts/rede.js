// A revisão global sinaliza mudanças. A revisão de cada formulário continua sendo a da abertura.
(() => {
    const aviso = document.getElementById("avisoRede");
    let revisao, usuarioId;
    let ocupado = false;

    async function sincronizar() {
        const modo = document.body.dataset.modo;
        if (["edicao", "formulario", "formulario-classe"].includes(modo)) return false;
        if (!await carregarClasses(false, modo === "classes")) {
            aviso.textContent = "Não foi possível atualizar as classes. Tentando novamente…";
            return false;
        }
        if (modo !== document.body.dataset.modo) return false;
        if (classeAtualId !== "roupas") {
            const classe = classeSelecionada();
            if (!classe) {
                selecionarClasse("roupas");
                return false;
            }
            document.getElementById("tituloAplicacao").textContent = classe.nome;
        }
        dadosCarregados = false;
        if (modo === "lista-classe") return carregarItensClasse();
        if (modo === "lista" || modo === "pesquisa") {
            if (!await carregarDados(true)) return false;
            if (modo === "pesquisa" && ultimaPesquisa) exibirResultados(ultimaPesquisa);
        }
        return true;
    }

    async function verificar() {
        if (ocupado || document.hidden || contaAcervo.aguardandoEntrada()) return;
        ocupado = true;
        try {
            const sessao = await requisitarAcervo("api.php?action=session");
            aviso.textContent = "";
            if (sessao.configurar) {
                if (!sessao.local) aviso.textContent = "Aguardando a criação do administrador no computador servidor.";
                else if (!document.getElementById("conta").open) contaAcervo.configurar();
                return;
            }
            if (usuarioId === undefined) {
                usuarioId = sessao.usuario.id;
                document.body.dataset.papel = sessao.usuario.papel;
                revisao = sessao.revisao;
                inicializarAplicacao();
            } else if (usuarioId !== sessao.usuario.id || document.body.dataset.papel !== sessao.usuario.papel) {
                location.reload();
            } else if (revisao !== sessao.revisao && await sincronizar()) {
                revisao = sessao.revisao;
            }
        } catch (erro) {
            aviso.textContent = erro.status === 401 ? "" : erro.message + " Tentando novamente…";
        } finally {
            ocupado = false;
        }
    }

    document.addEventListener("visibilitychange", verificar);
    window.setInterval(verificar, 5000);
    verificar();
})();

(() => {
    const porId = id => document.getElementById(id);
    const dialogo = porId("historico");
    const aviso = porId("avisoHistorico");
    const lista = porId("eventosHistorico");
    const mais = porId("maisHistorico");
    let alvo, antes, consulta = 0;

    async function carregar(reiniciar) {
        const numero = ++consulta;
        if (reiniciar) {
            alvo = porId("alvoHistorico").value;
            antes = "";
            lista.replaceChildren();
        }
        const filtros = new URLSearchParams({ action: "history", alvo, antes });
        aviso.textContent = "Carregando…";
        mais.hidden = true;
        try {
            const pagina = await requisitarAcervo("api.php?" + filtros);
            if (!dialogo.open || numero !== consulta) return;
            for (const evento of pagina.registros) {
                const item = document.createElement("li");
                const data = new Date(evento.instante.slice(0, 19).replace(" ", "T") + "Z");
                const autor = document.createElement("small");
                autor.textContent = data.toLocaleString("pt-BR") + " · " + evento.autor + " (#" + evento.autor_id + ")";
                item.textContent = [evento.operacao, evento.tipo + " #" + evento.alvo, evento.classe, evento.titulo]
                    .filter(Boolean).join(" · ");
                item.appendChild(autor);
                lista.appendChild(item);
                antes = evento.id;
            }
            aviso.textContent = lista.childElementCount ? "" : "Nenhum evento encontrado.";
            mais.hidden = !pagina.mais;
        } catch (erro) {
            if (numero === consulta) aviso.textContent = erro.message;
        }
    }

    porId("abrirHistorico").addEventListener("click", () => {
        dialogo.showModal();
        carregar(true);
    });
    porId("filtrarHistorico").addEventListener("submit", evento => {
        evento.preventDefault();
        carregar(true);
    });
    mais.addEventListener("click", () => carregar(false));
})();
