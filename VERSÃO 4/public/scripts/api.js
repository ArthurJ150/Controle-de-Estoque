async function requisitarAcervo(caminho, pedido = null) {
    const envio = pedido !== null;
    const configuracao = {
        method: envio ? "POST" : "GET",
        headers: { "X-Acervo": "4" },
        cache: "no-store",
        mode: "same-origin",
        signal: AbortSignal.timeout(envio ? 90000 : 30000)
    };
    if (envio) {
        configuracao.headers["Content-Type"] = "application/json";
        configuracao.body = JSON.stringify(pedido);
    }
    let resposta, resultado;
    try {
        resposta = await fetch(caminho, configuracao);
        resultado = await resposta.json();
    } catch (erro) {
        if (erro.name === "TimeoutError") {
            throw new Error(envio ? "Tempo esgotado. Atualize o acervo antes de tentar salvar novamente." :
                "Tempo esgotado ao consultar o acervo local.");
        }
        throw new Error("Não foi possível acessar a API local. Confira a rede e os serviços Apache e MySQL no servidor XAMPP.", { cause: erro });
    }
    if (!resposta.ok || resultado?.ok !== true) {
        if (resposta.status === 401 && pedido?.action !== "login") contaAcervo.pedirLogin();
        const falha = new Error(resultado?.error || "O servidor local não concluiu a operação.");
        falha.status = resposta.status;
        throw falha;
    }
    return resultado.data;
}

async function consultarLista(action, parametros = {}) {
    const dados = await requisitarAcervo("api.php?" + new URLSearchParams({ action, ...parametros }));
    if (!Array.isArray(dados)) throw new Error("O servidor local devolveu uma lista inválida.");
    return dados;
}

function enviarAcao(action, payload, id = null) {
    return requisitarAcervo("api.php", { action, payload: payload || {}, id });
}
