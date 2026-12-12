const contaAcervo = (() => {
    const porId = id => document.getElementById(id);
    const dialogo = porId("conta");
    const formulario = porId("formConta");
    const titulo = porId("tituloConta");
    const contexto = porId("contextoConta");
    const lista = porId("listaUsuarios");
    const aviso = porId("avisoConta");
    const nome = porId("nomeConta");
    const funcao = porId("funcaoConta");
    const senha = porId("senhaConta");
    const perfil = porId("adminConta");
    const salvar = porId("salvarConta");
    let atual = null;
    let acao = "";
    let id = null;
    let revisao;
    const papeis = { administrador: "Administrador", operador: "Operador", consulta: "Consulta" };

    function mostrarFormulario(modo, usuario = null) {
        acao = modo;
        id = usuario?.id ?? null;
        revisao = usuario?.revisao;
        const login = modo === "login";
        const ativar = modo === "activate";
        const editar = modo === "updateUser";
        formulario.reset();
        aviso.textContent = "";
        titulo.textContent = login ? "Entrar no acervo" : ativar ? "Criar administrador" : editar ? "Editar usuário" : "Novo usuário";
        contexto.textContent = login ? "Use seu nome e senha para continuar." : ativar ?
            "Crie a primeira conta de administrador. A partir de agora, será preciso entrar para acessar o acervo. Guarde a senha." :
            "Administradores também podem gerenciar usuários.";
        porId("fecharConta").hidden = login || ativar;
        porId("cancelarConta").hidden = login || ativar;
        porId("grupoFuncao").hidden = login;
        funcao.disabled = login;
        porId("grupoAdmin").hidden = login || ativar;
        lista.hidden = true;
        porId("acoesConta").hidden = true;
        formulario.hidden = false;
        salvar.textContent = login ? "Entrar" : ativar ? "Criar administrador" : "Salvar usuário";
        nome.value = usuario?.nome || "";
        funcao.value = usuario?.categoria || "";
        perfil.value = ativar ? "administrador" : usuario?.papel || "operador";
        perfil.disabled = editar && String(id) === String(atual.id);
        senha.required = !editar;
        senha.autocomplete = login ? "current-password" : "new-password";
        porId("rotuloSenha").textContent = editar ? "Nova senha (deixe em branco para manter)" :
            login ? "Senha *" : "Senha * (mínimo de 8 caracteres)";
        if (!dialogo.open) dialogo.showModal();
        nome.focus();
    }

    function pedirLogin() {
        delete document.body.dataset.papel;
        for (const modal of document.querySelectorAll("dialog[open]:not(#conta)")) modal.close();
        lista.replaceChildren();
        porId("eventosHistorico").replaceChildren();
        if (acao !== "login" || !dialogo.open) mostrarFormulario("login");
    }

    function exibirUsuario(usuario) {
        const item = document.createElement("div");
        const texto = document.createElement("span");
        texto.textContent = usuario.nome + " · " + usuario.categoria + " · " + papeis[usuario.papel];
        const editar = document.createElement("button");
        editar.type = "button";
        editar.textContent = "Editar";
        editar.addEventListener("click", () => mostrarFormulario("updateUser", usuario));
        item.append(texto, editar);
        if (String(usuario.id) !== String(atual.id)) {
            const excluir = document.createElement("button");
            excluir.type = "button";
            excluir.textContent = "Excluir";
            excluir.addEventListener("click", async () => {
                if (!confirm(`Excluir o usuário "${usuario.nome}"?`)) return;
                try {
                    await enviarAcao("deleteUser", { revisao: usuario.revisao }, usuario.id);
                    await abrirPainel();
                } catch (erro) {
                    aviso.textContent = erro.message;
                }
            });
            item.appendChild(excluir);
        }
        lista.appendChild(item);
    }

    async function abrirPainel() {
        try {
            atual = await requisitarAcervo("api.php?action=profile");
            const usuarios = atual?.administrador ? await consultarLista("users") : [];
            acao = "";
            aviso.textContent = "";
            titulo.textContent = "Acesso e usuários";
            contexto.textContent = `${atual.nome} · ${atual.categoria} · ${papeis[atual.papel]}`;
            lista.replaceChildren();
            usuarios.forEach(exibirUsuario);
            lista.hidden = !usuarios.length;
            formulario.hidden = true;
            porId("fecharConta").hidden = false;
            porId("acoesConta").hidden = false;
            porId("sairConta").hidden = !atual;
            porId("novoUsuario").hidden = !!atual && !atual.administrador;
            porId("abrirHistorico").hidden = !atual.administrador;
            if (!dialogo.open) dialogo.showModal();
        } catch (erro) {
            if (erro.status !== 401) interfaceRoupa.mostrarStatus(erro.message, true);
        }
    }

    porId("btConta").addEventListener("click", abrirPainel);
    porId("fecharConta").addEventListener("click", () => dialogo.close());
    dialogo.addEventListener("cancel", evento => {
        if (acao === "login" || acao === "activate") evento.preventDefault();
    });
    dialogo.addEventListener("close", () => formulario.reset());
    porId("novoUsuario").addEventListener("click", () => mostrarFormulario("createUser"));
    porId("cancelarConta").addEventListener("click", abrirPainel);
    porId("sairConta").addEventListener("click", async () => {
        try {
            await enviarAcao("logout");
            location.reload();
        } catch (erro) {
            aviso.textContent = erro.message;
        }
    });
    formulario.addEventListener("submit", async evento => {
        evento.preventDefault();
        salvar.disabled = true;
        aviso.textContent = "";
        try {
            await enviarAcao(acao, {
                nome: nome.value.trim(), categoria: funcao.value.trim(),
                senha: senha.value, papel: perfil.value, revisao
            }, id);
            senha.value = "";
            if (acao === "login" || acao === "activate") location.reload();
            else await abrirPainel();
        } catch (erro) {
            aviso.textContent = erro.message;
        } finally {
            salvar.disabled = false;
        }
    });
    return {
        pedirLogin,
        configurar: () => mostrarFormulario("activate"),
        aguardandoEntrada: () => dialogo.open && (acao === "login" || acao === "activate")
    };
})();
