const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const ExcelJS = require("exceljs");
const { createServer, initializeStorage } = require("../server");

const roupaDisponivel = {
    tipo: "Camisa fictícia",
    tamanho: "M",
    descricao: "Registro temporário de teste.",
    cor: "Azul",
    tipoPosse: "Disponível"
};

async function criarAmbiente(teste) {
    const rootDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "circolo-acervo-"));
    const server = createServer({ rootDirectory, port: 0 });
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    teste.after(async () => {
        await new Promise(resolve => server.close(resolve));
        await fs.rm(rootDirectory, { recursive: true, force: true });
    });
    return { rootDirectory, baseUrl };
}

async function request(baseUrl, route, method = "GET", body) {
    const response = await fetch(`${baseUrl}${route}`, {
        method,
        headers: body === undefined ? {} : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { response, data: await response.json() };
}

async function lerWorkbook(rootDirectory) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(path.join(rootDirectory, "banco.xlsx"));
    return workbook;
}

test("inicializa um arquivo Excel válido, com as abas e cabeçalhos reservados", async teste => {
    const ambiente = await criarAmbiente(teste);
    const { response, data } = await request(ambiente.baseUrl, "/api/health");
    assert.equal(response.status, 200);
    assert.deepEqual(data, { ok: true, database: "banco.xlsx" });

    const workbook = await lerWorkbook(ambiente.rootDirectory);
    assert.deepEqual(workbook.getWorksheet("Roupas").getRow(1).values.slice(1), [
        "id", "Tipo", "Tamanho", "Descrição", "Cor", "imagens", "Responsável",
        "CPF", "Telefone", "Email", "Endereço", "Tipo de posse", "Duração da Posse"
    ]);
    assert.deepEqual(workbook.getWorksheet("_AcervoClasses").getRow(1).values.slice(1), [
        "id", "nome", "campos", "aba"
    ]);
});

test("preserva workbooks existentes e atribui IDs ausentes usando aliases legados", async teste => {
    const rootDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "circolo-acervo-legado-"));
    teste.after(() => fs.rm(rootDirectory, { recursive: true, force: true }));
    const caminho = path.join(rootDirectory, "banco.xlsx");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Roupas");
    sheet.addRow(["Nome da Roupa", "Tamanho", "Descrição", "Cor"]);
    sheet.addRow(["Saia fictícia", "P", "Descrição preservada", "Verde"]);
    await workbook.xlsx.writeFile(caminho);

    await initializeStorage(rootDirectory);
    const reaberto = await lerWorkbook(rootDirectory);
    const roupas = reaberto.getWorksheet("Roupas");
    assert.equal(roupas.getRow(2).getCell(1).value, "Saia fictícia");
    assert.equal(roupas.getRow(2).getCell(2).value, "P");
    assert.match(String(roupas.getRow(2).getCell(5).value), /^[\da-f-]{36}$/);
    assert.ok(roupas.getRow(1).values.includes("Tipo de posse"));
});

test("nao sobrescreve um banco nao vazio que nao seja um workbook Excel valido", async teste => {
    const rootDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "circolo-acervo-invalido-"));
    teste.after(() => fs.rm(rootDirectory, { recursive: true, force: true }));
    const caminho = path.join(rootDirectory, "banco.xlsx");
    const original = Buffer.from("arquivo que nao e Excel");
    await fs.writeFile(caminho, original);

    await assert.rejects(initializeStorage(rootDirectory), /planilha Excel v[aá]lida/);
    assert.deepEqual(await fs.readFile(caminho), original);
});

test("preserva o CRUD de roupas e armazena imagens em arquivo local", async teste => {
    const ambiente = await criarAmbiente(teste);
    const imagem = Buffer.from("imagem jpeg ficticia").toString("base64");
    const criado = await request(ambiente.baseUrl, "/api/roupas", "POST", {
        ...roupaDisponivel,
        imagens: `data:image/jpeg;base64,${imagem}`
    });
    assert.equal(criado.response.status, 201);
    assert.match(criado.data.id, /^[\da-f-]{36}$/);
    assert.match(criado.data.imagens, /^\/imagens\/acervo-[\da-f-]{36}\.jpg$/);
    assert.deepEqual(await fs.readFile(path.join(ambiente.rootDirectory, criado.data.imagens.slice(1))), Buffer.from(imagem, "base64"));

    const listagem = await request(ambiente.baseUrl, "/api/roupas");
    assert.equal(listagem.response.status, 200);
    assert.equal(listagem.data.length, 1);
    assert.equal(listagem.data[0].tipo, roupaDisponivel.tipo);
    assert.equal(listagem.data[0].imagens, criado.data.imagens);

    const atualizado = await request(ambiente.baseUrl, `/api/roupas/${criado.data.id}`, "PUT", {
        ...roupaDisponivel,
        tipo: "Camisa editada",
        descricao: "Informação atualizada."
    });
    assert.equal(atualizado.response.status, 200);
    assert.equal(atualizado.data.id, criado.data.id);
    assert.equal(atualizado.data.tipo, "Camisa editada");

    const excluido = await request(ambiente.baseUrl, `/api/roupas/${criado.data.id}`, "DELETE");
    assert.equal(excluido.response.status, 200);
    assert.deepEqual((await request(ambiente.baseUrl, "/api/roupas")).data, []);
});

test("mantém classes e registros personalizados isolados em abas próprias", async teste => {
    const ambiente = await criarAmbiente(teste);
    const definicao = {
        nome: "Instrumentos",
        campos: [
            { id: "campo_1", rotulo: "Nome", tipo: "texto", obrigatorio: true },
            { id: "campo_2", rotulo: "Estado", tipo: "selecao", obrigatorio: true, opcoes: ["Em uso", "Em manutenção"] },
            { id: "campo_3", rotulo: "Aquisição", tipo: "data", obrigatorio: false },
            { id: "campo_4", rotulo: "Foto", tipo: "imagem", obrigatorio: false }
        ]
    };
    const criada = await request(ambiente.baseUrl, "/api/classes", "POST", definicao);
    assert.equal(criada.response.status, 201);
    assert.equal(criada.data.nome, "Instrumentos");
    assert.equal(criada.data.aba.length, 31);

    const values = {
        campo_1: "Violino",
        campo_2: "Em uso",
        campo_3: "2026-03-15",
        campo_4: `data:image/jpeg;base64,${Buffer.from("foto ficticia").toString("base64")}`
    };
    const item = await request(ambiente.baseUrl, `/api/classes/${criada.data.id}/itens`, "POST", { values });
    assert.equal(item.response.status, 201);
    assert.match(item.data.values.campo_4, /^\/imagens\//);

    const workbook = await lerWorkbook(ambiente.rootDirectory);
    assert.equal(workbook.getWorksheet("Roupas").rowCount, 1);
    assert.equal(workbook.getWorksheet(criada.data.aba).getRow(2).getCell(2).value, "Violino");

    const lista = await request(ambiente.baseUrl, `/api/classes/${criada.data.id}/itens`);
    assert.equal(lista.data.length, 1);
    assert.equal(lista.data[0].values.campo_3, "2026-03-15");

    const atualizado = await request(
        ambiente.baseUrl,
        `/api/classes/${criada.data.id}/itens/${item.data.id}`,
        "PUT",
        { values: { ...values, campo_2: "Em manutenção", campo_4: "" } }
    );
    assert.equal(atualizado.response.status, 200);
    assert.equal(atualizado.data.values.campo_2, "Em manutenção");

    const excluido = await request(
        ambiente.baseUrl,
        `/api/classes/${criada.data.id}/itens/${item.data.id}`,
        "DELETE"
    );
    assert.equal(excluido.response.status, 200);
    assert.deepEqual((await request(ambiente.baseUrl, `/api/classes/${criada.data.id}/itens`)).data, []);
    assert.equal((await request(ambiente.baseUrl, "/api/classes")).data[0].id, criada.data.id);
});

test("valida os dados e rejeita origem de navegador externa", async teste => {
    const ambiente = await criarAmbiente(teste);
    const incompleto = await request(ambiente.baseUrl, "/api/roupas", "POST", { ...roupaDisponivel, tipo: "" });
    assert.equal(incompleto.response.status, 400);
    assert.match(incompleto.data.error, /Tipo/);
    assert.deepEqual((await request(ambiente.baseUrl, "/api/roupas")).data, []);

    const externo = await fetch(`${ambiente.baseUrl}/api/roupas`, {
        headers: { Origin: "http://example.test" }
    });
    assert.equal(externo.status, 403);
    assert.match((await externo.json()).error, /conexões locais/);
});

test("serializa gravações concorrentes sem perder registros", async teste => {
    const ambiente = await criarAmbiente(teste);
    const inclusoes = await Promise.all(Array.from({ length: 5 }, (_, indice) =>
        request(ambiente.baseUrl, "/api/roupas", "POST", { ...roupaDisponivel, tipo: `Roupa ${indice}` })
    ));
    assert.ok(inclusoes.every(item => item.response.status === 201));
    const lista = await request(ambiente.baseUrl, "/api/roupas");
    assert.equal(lista.data.length, 5);
    assert.equal(new Set(lista.data.map(item => item.id)).size, 5);
});
