// Executa uma instância temporária do MariaDB do XAMPP, sem usar o serviço ou os bancos existentes.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const net = require("node:net");
const vm = require("node:vm");
const { once } = require("node:events");
const { setTimeout: esperar } = require("node:timers/promises");

const raiz = path.resolve(__dirname, "..");
const pastaMySQL = process.env.ACERVO_MYSQL_BIN || "C:/xampp/mysql/bin";
const php = process.env.ACERVO_PHP || "C:/xampp/php/php.exe";
const bin = comando => path.join(pastaMySQL, comando + ".exe");
const tmp = fs.realpathSync(os.tmpdir());
let diretorio, portaBanco, base, banco, servidor, cliente;

async function portaLivre() {
    const socket = net.createServer();
    socket.listen(0, "127.0.0.1");
    await once(socket, "listening");
    const porta = socket.address().port;
    await new Promise(resolve => socket.close(resolve));
    return porta;
}

async function iniciar(exe, opcoes, verificar, env = process.env) {
    const processo = spawn(exe, opcoes, { cwd: diretorio, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let mensagens = "";
    processo.stderr.on("data", dados => { mensagens = (mensagens + dados).slice(-1200); });
    processo.stdout.resume();
    await once(processo, "spawn");
    for (let i = 0; i < 150 && processo.exitCode === null; i++) {
        await esperar(100);
        try { if (await verificar()) return processo; } catch { /* aguardando início */ }
    }
    processo.kill();
    throw new Error("Falha ao iniciar " + exe + ": " + mensagens);
}

function argumentosMySQL() {
    return ["--no-defaults", "-h127.0.0.1", "-P" + portaBanco, "-uroot"];
}

before(async () => {
    diretorio = fs.mkdtempSync(path.join(tmp, "circolo-v3-testes-"));
    portaBanco = await portaLivre();
    const db = path.join(diretorio, "db");
    execFileSync(bin("mysql_install_db"), ["--datadir=" + db, "--port=" + portaBanco, "--silent"],
        { cwd: diretorio, windowsHide: true });
    banco = await iniciar(bin("mysqld"), ["--defaults-file=" + path.join(db, "my.ini"), "--console",
        "--bind-address=127.0.0.1", "--max-allowed-packet=1M", "--tmpdir=" + diretorio], () => {
        const caminho = execFileSync(bin("mysql"), [...argumentosMySQL(), "-N", "-B", "--raw", "-e", "SELECT @@datadir"],
            { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
        return fs.realpathSync(caminho) === fs.realpathSync(db);
    });
    const porta = await portaLivre();
    base = "http://127.0.0.1:" + porta + "/";
    servidor = await iniciar(php, ["-d", "session.save_path=" + diretorio, "-d", "post_max_size=68M",
        "-d", "upload_tmp_dir=" + diretorio, "-d", "error_log=" + path.join(diretorio, "php.log"),
        "-S", "127.0.0.1:" + porta, "-t", path.join(raiz, "public")], async () => {
            const resposta = await fetch(base);
            return resposta.ok && (await resposta.text()).includes("Gestão do acervo");
        },
        { ...process.env, ACERVO_TESTE: "1", ACERVO_PORTA: String(portaBanco), ACERVO_USUARIO: "root", ACERVO_SENHA: "" });
    cliente = criarCliente();
});

after(async () => {
    if (servidor && servidor.exitCode === null) {
        const fim = once(servidor, "exit");
        servidor.kill();
        await fim;
    }
    if (banco && banco.exitCode === null) {
        const fim = once(banco, "exit");
        execFileSync(bin("mysqladmin"), [...argumentosMySQL(), "shutdown"], { windowsHide: true, timeout: 15000 });
        await fim;
    }
    if (diretorio && path.dirname(diretorio) === tmp && path.basename(diretorio).startsWith("circolo-v3-testes-")
        && fs.realpathSync(diretorio) === diretorio) {
        fs.rmSync(diretorio, { recursive: true, maxRetries: 4 });
    }
});

function criarCliente() {
    let cookie = "";
    async function local(caminho, opcoes = {}) {
        const url = new URL(caminho, base);
        assert.equal(url.origin, new URL(base).origin);
        const resposta = await fetch(url, { ...opcoes, headers: { ...opcoes.headers, cookie } });
        const nova = resposta.headers.get("set-cookie");
        if (nova) cookie = nova.split(";")[0];
        return resposta;
    }
    const contexto = vm.createContext({ fetch: local, AbortSignal, URLSearchParams, contaAcervo: { pedirLogin() {} } });
    vm.runInContext(fs.readFileSync(path.join(raiz, "public/scripts/api.js"), "utf8"), contexto);
    return { local, enviar: contexto.enviarAcao, listar: contexto.consultarLista, perfil: () => contexto.requisitarAcervo("api.php?action=profile") };
}

const roupa = { tipo: "Chapéu d'água", descricao: "Acervo 🧵\nTeste local", tamanho: "G", cor: "Cinza", tipoPosse: "Disponível" };
const emprestimo = { ...roupa, tipoPosse: "Empréstimo para evento único", responsavel: "Pessoa fictícia", telefone: "(00) 00000-0000" };
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP//Z", "base64");
const foto = bytes => "data:image/jpeg;base64," + bytes.toString("base64");
const campos = ["texto", "texto_longo", "numero", "data", "selecao", "imagem"].map((tipo, i) => ({
    id: "campo_" + (i + 1), tipo, rotulo: "Campo " + (i + 1), obrigatorio: true,
    ...(tipo === "selecao" ? { opcoes: ["Metal", "Madeira"] } : {})
}));

test("página, sugestões e banco novo disponíveis sem serviços externos", async () => {
    assert.match(await (await fetch(base)).text(), /Gestão do acervo/);
    assert.ok((await (await fetch(base + "dados/opcoes-roupa.json")).json()).cores.includes("Vinho"));
    assert.equal((await fetch(base + "api.php?action=list")).status, 403);
    assert.deepEqual(await cliente.listar("classes"), []);
    assert.deepEqual(await cliente.listar("list"), []);
    assert.equal(await cliente.perfil(), null);
    await assert.rejects(cliente.enviar("desconhecida", {}), { status: 400 });
});

test("cadastro, leitura em outra sessão, empréstimo, devolução e exclusão", async () => {
    const { id } = await cliente.enviar("create", roupa);
    const [item] = await criarCliente().listar("list");
    assert.equal(item.tipo, roupa.tipo);
    assert.equal(item.descricao, roupa.descricao);
    assert.equal(item.id, id);
    await cliente.enviar("update", emprestimo, id);
    assert.equal((await cliente.listar("list"))[0].telefone, emprestimo.telefone);
    await cliente.enviar("update", roupa, id);
    assert.equal((await cliente.listar("list"))[0].responsavel, "");
    await cliente.enviar("delete", {}, id);
    await assert.rejects(cliente.enviar("update", roupa, id), { status: 404 });
    assert.deepEqual(await cliente.listar("list"), []);
});

test("o servidor valida posse, campos obrigatórios, telefone, e-mail e foto antes de confirmar", async () => {
    for (const item of [
        { ...roupa, descricao: "" }, { ...roupa, tamanho: "M".repeat(31) }, { ...roupa, tipoPosse: "vendido" },
        { ...roupa, cpf: "teste" }, { ...roupa, duracaoPosse: "1 semana" }, { ...emprestimo, responsavel: "" },
        { ...emprestimo, telefone: "123" }, { ...emprestimo, email: "sem-arroba" },
        { ...roupa, imagens: "https://example.test/foto.jpg" }, { ...roupa, imagens: "data:image/jpeg;base64,AA==" }
    ]) await assert.rejects(cliente.enviar("create", item), { status: 422 });
    assert.deepEqual(await cliente.listar("list"), []);
});

test("JPEG maior que 1 MiB, preservação, reversão de edição inválida, troca e remoção", async () => {
    // Vários segmentos COM válidos permitem exercitar o limite de pacote do MySQL.
    const comentario = Buffer.concat([Buffer.from([255, 254, 255, 255]), Buffer.alloc(65533, 65)]);
    const grande = Buffer.concat([jpeg.subarray(0, 2), ...Array(21).fill(comentario), jpeg.subarray(2)]);
    const { id } = await cliente.enviar("create", { ...roupa, imagens: foto(grande) });
    const [item] = await cliente.listar("list");
    assert.match(item.imagens, /^api\.php\?foto=[a-f0-9]{32}$/);
    const resposta = await cliente.local(item.imagens);
    assert.equal(resposta.headers.get("content-type"), "image/jpeg");
    assert.ok(Buffer.from(await resposta.arrayBuffer()).equals(grande));
    await cliente.enviar("update", { ...item, cor: "Verde" }, id);
    await assert.rejects(cliente.enviar("update", { ...item, cor: "Preto", imagens: "inválida" }, id), { status: 422 });
    const [depois] = await cliente.listar("list");
    assert.equal(depois.imagens, item.imagens);
    assert.equal(depois.cor, "Verde");
    await cliente.enviar("update", { ...roupa, imagens: foto(jpeg) }, id);
    assert.equal((await cliente.local(item.imagens)).status, 404);
    const [substituido] = await cliente.listar("list");
    await cliente.enviar("update", { ...roupa, imagens: "" }, id);
    assert.equal((await cliente.local(substituido.imagens)).status, 404);
    await cliente.enviar("delete", {}, id);
});

test("classes, seis tipos de campo, totais, isolamento, renomeação e exclusão segura", async () => {
    const { id: classId } = await cliente.enviar("createClass", { nome: "Instrumentos", campos });
    for (const nome of ["Roupas", " instrumentos "]) {
        await assert.rejects(cliente.enviar("createClass", { nome, campos }));
    }
    await assert.rejects(cliente.enviar("deleteClass", { classId: "1" }));
    const values = { campo_1: "Violão", campo_2: "Conservado", campo_3: "0", campo_4: "2024-02-29", campo_5: "Madeira", campo_6: foto(jpeg) };
    const dados = { classId, values, quantidade: 4, situacao: "emprestado" };
    for (const mudanca of [{ campo_1: "" }, { campo_3: "abc" }, { campo_4: "2025-02-29" }, { campo_5: "Outro" }, { campo_6: "" }]) {
        await assert.rejects(cliente.enviar("createItem", { ...dados, values: { ...values, ...mudanca } }), { status: 422 });
    }
    await assert.rejects(cliente.enviar("createItem", { ...dados, quantidade: -1 }), { status: 422 });
    const { id } = await cliente.enviar("createItem", dados);
    const [item] = await cliente.listar("items", { classId });
    assert.equal(item.values.campo_4, values.campo_4);
    assert.equal(item.values.campo_3, "0");
    const inventario = await cliente.listar("inventory");
    assert.equal(inventario.find(classe => classe.id === classId).emprestados, 4);
    assert.equal(inventario.find(classe => classe.id === "roupas").total, 0);
    assert.deepEqual(await cliente.listar("list"), []);
    await assert.rejects(cliente.enviar("delete", {}, id), { status: 404 });
    await assert.rejects(cliente.enviar("deleteClass", { classId }), { status: 409 });
    await cliente.enviar("updateItem", { ...item, classId, situacao: "vendido", quantidade: 2 }, id);
    await cliente.enviar("renameClass", { classId, nome: "Música" });
    const categoria = (await cliente.listar("inventory")).find(classe => classe.id === classId);
    assert.equal(categoria.nome, "Música");
    assert.equal(categoria.vendidos, 2);
    await cliente.enviar("deleteItem", { classId }, id);
    assert.equal((await cliente.local(item.values.campo_6)).status, 404);
    await cliente.enviar("deleteClass", { classId });
    assert.deepEqual(await cliente.listar("classes"), []);
});

test("login opcional protege também as fotos, perfil, permissões e encerramento da sessão", async () => {
    const anonimo = criarCliente();
    const { id } = await cliente.enviar("create", { ...roupa, imagens: foto(jpeg) });
    const [item] = await cliente.listar("list");
    const admin = { nome: "Usuário de teste", categoria: "Responsável", senha: "senha-teste-local" };
    await cliente.enviar("activate", admin);
    assert.equal((await cliente.perfil()).administrador, true);
    await assert.rejects(anonimo.listar("list"), { status: 401 });
    await assert.rejects(anonimo.enviar("delete", {}, id), { status: 401 });
    assert.equal((await anonimo.local(item.imagens)).status, 401);
    assert.equal((await cliente.local(item.imagens)).status, 200);
    const editor = { nome: "Editor", categoria: "Acervo", senha: "teste-local-editor" };
    const conta = await cliente.enviar("createUser", editor);
    assert.ok((await cliente.listar("users")).every(u => !("senha" in u)));
    await anonimo.enviar("login", editor);
    await assert.rejects(anonimo.listar("users"), { status: 403 });
    await cliente.enviar("updateUser", { ...editor, categoria: "Outra função", senha: "" }, conta.id);
    await assert.rejects(anonimo.listar("list"), { status: 401 });
    await cliente.enviar("deleteUser", {}, conta.id);
    await cliente.enviar("logout");
    await assert.rejects(cliente.listar("list"), { status: 401 });
    await cliente.enviar("login", admin);
    await cliente.enviar("delete", {}, id);
});
