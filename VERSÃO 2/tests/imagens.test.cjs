const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const frontend = fs.readFileSync(path.join(__dirname, "../scripts/script.js"), "utf8");
const inicio = frontend.indexOf("function obterDadosImagem(");
const fim = frontend.indexOf("function carregarImagemComAlternativas(", inicio);
const codigo = frontend.slice(inicio, fim);

function carregarLeitorDeImagem() {
    const contexto = vm.createContext({
        URL,
        window: { location: { href: "http://127.0.0.1:4173/" } }
    });
    vm.runInContext(codigo, contexto);
    return valor => contexto.obterDadosImagem(valor);
}

test("imagens locais salvas no banco são carregadas apenas do diretório de imagens", () => {
    const obterDados = carregarLeitorDeImagem();
    const url = "/imagens/acervo-12345678-1234-1234-1234-123456789abc.jpg";
    assert.deepEqual(JSON.parse(JSON.stringify(obterDados(url))), {
        fontes: [url],
        link: `http://127.0.0.1:4173${url}`,
        drive: false
    });
    assert.equal(obterDados("/imagens/../banco.xlsx").fontes.length, 0);
    assert.equal(obterDados("/imagens/acervo-invalido.jpg").fontes.length, 0);
});

test("links antigos do Google Drive e imagens externas continuam compatíveis", () => {
    const obterDados = carregarLeitorDeImagem();
    const drive = obterDados("https://drive.google.com/file/d/ARQUIVO-FICTICIO/view?resourcekey=chave-teste");
    assert.equal(drive.drive, true);
    assert.equal(drive.fontes.length, 2);
    for (const endereco of [...drive.fontes, drive.link]) {
        assert.equal(new URL(endereco).searchParams.get("resourcekey"), "chave-teste");
    }

    const externo = obterDados("https://imagens.example/foto.jpg");
    assert.equal(externo.drive, false);
    assert.deepEqual(JSON.parse(JSON.stringify(externo)), {
        fontes: ["https://imagens.example/foto.jpg"],
        link: "https://imagens.example/foto.jpg",
        drive: false
    });
});
