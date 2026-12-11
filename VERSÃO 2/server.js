const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const ExcelJS = require("exceljs");

const ROOT = __dirname;
const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 4173;
const DATABASE_NAME = "banco.xlsx";
const IMAGE_DIRECTORY = "imagens";
const CLASS_SHEET = "_AcervoClasses";
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const CLASS_FIELD_TYPES = new Set(["texto", "texto_longo", "numero", "data", "selecao", "imagem"]);
const CLOTHING_FIELDS = [
    { key: "id", header: "id", aliases: ["id"] },
    { key: "tipo", header: "Tipo", aliases: ["tipo", "nome", "nomeroupa", "nomedaroupa"] },
    { key: "tamanho", header: "Tamanho", aliases: ["tamanho"] },
    { key: "descricao", header: "Descrição", aliases: ["descricao", "descricaodaroupa"] },
    { key: "cor", header: "Cor", aliases: ["cor", "corroupa"] },
    { key: "imagens", header: "imagens", aliases: ["imagens"] },
    { key: "responsavel", header: "Responsável", aliases: ["responsavel", "responsavelatual"] },
    { key: "cpf", header: "CPF", aliases: ["cpf"] },
    { key: "telefone", header: "Telefone", aliases: ["telefone", "telefonedapessoa", "telefonedoresponsavel"] },
    { key: "email", header: "Email", aliases: ["email"] },
    { key: "endereco", header: "Endereço", aliases: ["endereco"] },
    { key: "tipoPosse", header: "Tipo de posse", aliases: ["tipoposse", "tipodeposse", "posse"] },
    { key: "duracaoPosse", header: "Duração da Posse", aliases: ["duracaodaposse", "duracaoposse"] }
];

function normalizeHeader(value) {
    return String(value ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

function validationError(message) {
    const error = new Error(message);
    error.statusCode = 400;
    return error;
}

function notFoundError(message) {
    const error = new Error(message);
    error.statusCode = 404;
    return error;
}

function cellText(cell, tipo = "") {
    const value = cell.value;
    if (value === null || value === undefined) return "";
    if (value instanceof Date) {
        return tipo === "data" ? value.toISOString().slice(0, 10) : value.toISOString();
    }
    if (typeof value === "object") {
        if (value.result !== undefined) return String(value.result ?? "");
        if (value.text !== undefined) return String(value.text);
        if (Array.isArray(value.richText)) return value.richText.map(part => part.text).join("");
    }
    return String(value).trim();
}

function ensureClothingSheet(workbook) {
    let sheet = workbook.getWorksheet("Roupas");
    if (!sheet) sheet = workbook.addWorksheet("Roupas");
    if (sheet.rowCount === 0 || !sheet.getRow(1).values.some(value => value !== null && value !== undefined && String(value).trim())) {
        sheet.getRow(1).values = CLOTHING_FIELDS.map(field => field.header);
    }

    const columns = getClothingColumns(sheet);
    let changed = false;
    for (const field of CLOTHING_FIELDS) {
        if (columns[field.key] === -1) {
            const column = sheet.columnCount + 1;
            sheet.getCell(1, column).value = field.header;
            columns[field.key] = column;
            changed = true;
        }
    }
    const idColumn = columns.id;
    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
        const row = sheet.getRow(rowNumber);
        const hasData = CLOTHING_FIELDS.some(field => field.key !== "id" &&
            cellText(row.getCell(columns[field.key])).length > 0);
        if (hasData && !cellText(row.getCell(idColumn))) {
            row.getCell(idColumn).value = randomUUID();
            changed = true;
        }
    }
    return { sheet, columns, changed };
}

function getClothingColumns(sheet) {
    const headers = sheet.getRow(1);
    const normalized = new Map();
    for (let column = 1; column <= sheet.columnCount; column++) {
        const key = normalizeHeader(cellText(headers.getCell(column)));
        if (key && !normalized.has(key)) normalized.set(key, column);
    }
    return Object.fromEntries(CLOTHING_FIELDS.map(field => [
        field.key,
        field.aliases.map(normalizeHeader).map(alias => normalized.get(alias)).find(Boolean) || -1
    ]));
}

function ensureClassesSheet(workbook) {
    let sheet = workbook.getWorksheet(CLASS_SHEET);
    if (!sheet) sheet = workbook.addWorksheet(CLASS_SHEET);
    if (sheet.rowCount === 0) {
        sheet.getRow(1).values = ["id", "nome", "campos", "aba"];
        return { sheet, changed: true };
    }
    const headers = sheet.getRow(1);
    const expected = ["id", "nome", "campos", "aba"];
    for (let index = 0; index < expected.length; index++) {
        if (normalizeHeader(cellText(headers.getCell(index + 1))) !== expected[index]) {
            throw new Error("A aba reservada para as classes existe com um formato inesperado.");
        }
    }
    return { sheet, changed: false };
}

async function writeWorkbook(workbook, databasePath) {
    const temporaryPath = `${databasePath}.${randomUUID()}.tmp`;
    try {
        await workbook.xlsx.writeFile(temporaryPath);
        await fs.rename(temporaryPath, databasePath);
    } catch (error) {
        await fs.rm(temporaryPath, { force: true }).catch(() => {});
        throw error;
    }
}

async function loadWorkbook(databasePath) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(databasePath);
    return workbook;
}

async function initializeStorage(rootDirectory = ROOT) {
    const databasePath = path.join(rootDirectory, DATABASE_NAME);
    const imagesPath = path.join(rootDirectory, IMAGE_DIRECTORY);
    await fs.mkdir(imagesPath, { recursive: true });

    let workbook;
    let shouldWrite = false;
    try {
        const stat = await fs.stat(databasePath);
        if (stat.size === 0) {
            workbook = new ExcelJS.Workbook();
            shouldWrite = true;
        } else {
            workbook = await loadWorkbook(databasePath);
        }
    } catch (error) {
        if (error.code !== "ENOENT") {
            throw new Error(`Não foi possível abrir ${DATABASE_NAME}. Confira se o arquivo é uma planilha Excel válida.`);
        }
        workbook = new ExcelJS.Workbook();
        shouldWrite = true;
    }

    const clothing = ensureClothingSheet(workbook);
    const classes = ensureClassesSheet(workbook);
    shouldWrite = shouldWrite || clothing.changed || classes.changed;
    if (shouldWrite) await writeWorkbook(workbook, databasePath);
    return { databasePath, imagesPath };
}

function validateClothingData(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw validationError("Os dados enviados são inválidos.");
    }
    const result = {};
    const definitions = {
        tipo: { label: "Tipo", limit: 100, required: true },
        cor: { label: "Cor", limit: 50, required: true },
        tamanho: { label: "Tamanho", limit: 30, required: true },
        tipoPosse: { label: "Posse ou empréstimo", limit: 40, required: true },
        descricao: { label: "Descrição e observações", limit: 1000, required: true },
        responsavel: { label: "Responsável atual", limit: 100 },
        cpf: { label: "CPF", limit: 14 },
        telefone: { label: "Telefone", limit: 15 },
        email: { label: "Email", limit: 254 },
        endereco: { label: "Endereço", limit: 250 },
        duracaoPosse: { label: "Duração da posse", limit: 100 }
    };
    for (const [key, definition] of Object.entries(definitions)) {
        result[key] = String(data[key] || "").trim();
        if (definition.required && !result[key]) throw validationError(`O campo "${definition.label}" é obrigatório.`);
        if (result[key].length > definition.limit) {
            throw validationError(`O campo "${definition.label}" excede o limite de ${definition.limit} caracteres.`);
        }
    }
    result.imagens = String(data.imagens || "").trim();

    const validPossessions = ["Disponível", "Empréstimo para evento único", "Empréstimo para temporada"];
    if (!validPossessions.includes(result.tipoPosse)) {
        throw validationError("Selecione uma opção válida para posse ou empréstimo.");
    }
    const available = normalizeHeader(result.tipoPosse) === normalizeHeader("Disponível");
    if (available && [result.responsavel, result.cpf, result.telefone, result.email, result.endereco].some(Boolean)) {
        throw validationError("Não informe dados de responsável enquanto a roupa estiver disponível.");
    }
    if (available && result.duracaoPosse) {
        throw validationError("A duração só pode ser informada quando a roupa estiver emprestada.");
    }
    if (!available && (!result.responsavel || !result.telefone)) {
        throw validationError("Informe o responsável atual e o telefone para uma roupa emprestada.");
    }
    const digits = result.telefone.replace(/\D/g, "");
    if (result.telefone && (!/^[0-9()+.\s-]+$/.test(result.telefone) || !/^\d{10,11}$/.test(digits))) {
        throw validationError("Informe o DDD e um telefone com 10 ou 11 números, sem letras.");
    }
    if (result.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email)) {
        throw validationError("Informe um email válido.");
    }
    return result;
}

function validateClassDefinition(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw validationError("Os dados da classe são inválidos.");
    }
    const name = String(data.nome || "").trim();
    if (!name || name.length > 60) throw validationError("Informe um nome de classe com até 60 caracteres.");
    if (normalizeHeader(name) === "roupas") throw validationError("O nome Roupas já pertence à classe existente.");
    if (!Array.isArray(data.campos) || !data.campos.length || data.campos.length > 30) {
        throw validationError("Adicione de 1 a 30 campos à classe.");
    }

    const fields = data.campos.map((field, index) => {
        if (!field || typeof field !== "object" || Array.isArray(field)) {
            throw validationError("A definição de um campo é inválida.");
        }
        const id = String(field.id || "");
        const label = String(field.rotulo || "").trim();
        const type = String(field.tipo || "");
        if (id !== `campo_${index + 1}`) throw validationError("Os identificadores dos campos são inválidos.");
        if (!label || label.length > 80) throw validationError("Cada campo precisa de um rótulo com até 80 caracteres.");
        if (!CLASS_FIELD_TYPES.has(type)) throw validationError("Um campo usa um tipo não permitido.");
        const validated = { id, rotulo: label, tipo: type, obrigatorio: field.obrigatorio === true };
        if (type === "selecao") {
            if (!Array.isArray(field.opcoes) || !field.opcoes.length || field.opcoes.length > 50) {
                throw validationError("Cada campo de seleção precisa de 1 a 50 opções.");
            }
            validated.opcoes = field.opcoes.map(option => String(option || "").trim());
            if (validated.opcoes.some(option => !option || option.length > 100)) {
                throw validationError("As opções de seleção devem ter entre 1 e 100 caracteres.");
            }
            if (new Set(validated.opcoes.map(normalizeHeader)).size !== validated.opcoes.length) {
                throw validationError("As opções de cada campo de seleção devem ser únicas.");
            }
        }
        return validated;
    });
    return { nome: name, campos: fields };
}

function validateClassValues(schema, data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw validationError("Os dados do registro são inválidos.");
    }
    const values = {};
    for (const field of schema.campos) {
        const value = String(data[field.id] ?? "").trim();
        if (field.obrigatorio && !value) throw validationError(`Preencha o campo "${field.rotulo}".`);
        if (field.tipo !== "imagem" && value.length > 5000) {
            throw validationError(`O campo "${field.rotulo}" excede o limite de 5000 caracteres.`);
        }
        if (field.tipo === "texto" && value.length > 500) {
            throw validationError(`O campo "${field.rotulo}" excede o limite de 500 caracteres.`);
        }
        if (field.tipo === "numero" && value && !Number.isFinite(Number(value))) {
            throw validationError(`Informe um número válido no campo "${field.rotulo}".`);
        }
        if (field.tipo === "data" && value) {
            const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
            const date = match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : null;
            if (!date || date.toISOString().slice(0, 10) !== value) {
                throw validationError(`Informe uma data válida no campo "${field.rotulo}".`);
            }
        }
        if (field.tipo === "selecao" && value && !field.opcoes.includes(value)) {
            throw validationError(`Selecione uma opção válida no campo "${field.rotulo}".`);
        }
        values[field.id] = value;
    }
    return values;
}

async function storeImage(dataUrl, imagesPath) {
    const value = String(dataUrl || "").trim();
    if (!value.startsWith("data:")) return value;
    const match = value.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match || match[1].length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4) {
        throw validationError("A imagem enviada não está em um formato válido ou excede 2 MB.");
    }
    const buffer = Buffer.from(match[1], "base64");
    if (!buffer.length || buffer.length > MAX_IMAGE_BYTES || buffer.toString("base64") !== match[1]) {
        throw validationError("A imagem enviada não está em um formato válido ou excede 2 MB.");
    }
    const filename = `acervo-${randomUUID()}.jpg`;
    await fs.writeFile(path.join(imagesPath, filename), buffer, { flag: "wx" });
    return `/${IMAGE_DIRECTORY}/${filename}`;
}

async function prepareClothingImages(values, imagesPath) {
    values.imagens = await storeImage(values.imagens, imagesPath);
    return values;
}

async function prepareClassImages(schema, values, imagesPath) {
    for (const field of schema.campos) {
        if (field.tipo === "imagem") values[field.id] = await storeImage(values[field.id], imagesPath);
    }
    return values;
}

function readClothingRows(sheet, columns) {
    const records = [];
    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
        const row = sheet.getRow(rowNumber);
        const record = {};
        for (const field of CLOTHING_FIELDS) {
            record[field.key] = columns[field.key] > 0 ? cellText(row.getCell(columns[field.key])) : "";
        }
        if (CLOTHING_FIELDS.some(field => field.key !== "id" && record[field.key])) records.push(record);
    }
    return records;
}

function readClasses(sheet) {
    const classes = [];
    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
        const row = sheet.getRow(rowNumber);
        const id = cellText(row.getCell(1));
        const name = cellText(row.getCell(2));
        const rawFields = cellText(row.getCell(3));
        const tabName = cellText(row.getCell(4));
        if (!id || !name || !tabName) continue;
        let fields;
        try {
            fields = JSON.parse(rawFields || "[]");
        } catch {
            throw new Error("A configuração de campos de uma classe está inválida.");
        }
        if (!Array.isArray(fields)) throw new Error("A configuração de campos de uma classe está inválida.");
        classes.push({ id, nome: name, campos: fields, aba: tabName });
    }
    return classes;
}

function getClass(workbook, classId) {
    const metadata = workbook.getWorksheet(CLASS_SHEET);
    const classDefinition = readClasses(metadata).find(item => item.id === String(classId));
    if (!classDefinition) throw notFoundError("A classe selecionada não existe. Atualize a lista de classes.");
    const sheet = workbook.getWorksheet(classDefinition.aba);
    if (!sheet) throw notFoundError("A aba de dados da classe não foi encontrada.");
    return { ...classDefinition, sheet };
}

function readClassItems(classDefinition) {
    const records = [];
    for (let rowNumber = 2; rowNumber <= classDefinition.sheet.rowCount; rowNumber++) {
        const row = classDefinition.sheet.getRow(rowNumber);
        const id = cellText(row.getCell(1));
        if (!id) continue;
        const values = {};
        classDefinition.campos.forEach((field, index) => {
            values[field.id] = cellText(row.getCell(index + 2), field.tipo);
        });
        records.push({ id, values });
    }
    return records;
}

function findRecordRow(sheet, id, idColumn = 1) {
    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
        if (cellText(sheet.getRow(rowNumber).getCell(idColumn)) === String(id)) return rowNumber;
    }
    throw notFoundError("O registro selecionado não existe mais. Atualize a lista.");
}

function parseRoute(pathname) {
    let decoded;
    try {
        decoded = decodeURIComponent(pathname);
    } catch {
        throw validationError("O endereço solicitado é inválido.");
    }
    let match;
    if (decoded === "/api/health" && !decoded.includes("\0")) return { action: "health" };
    if (decoded === "/api/roupas") return { action: "clothing" };
    if (decoded === "/api/classes") return { action: "classes" };
    match = decoded.match(/^\/api\/roupas\/([^/]+)$/);
    if (match) return { action: "clothingRecord", id: match[1] };
    match = decoded.match(/^\/api\/classes\/([^/]+)\/itens$/);
    if (match) return { action: "classItems", classId: match[1] };
    match = decoded.match(/^\/api\/classes\/([^/]+)\/itens\/([^/]+)$/);
    if (match) return { action: "classItem", classId: match[1], id: match[2] };
    if (decoded.startsWith("/api/")) throw notFoundError("A operação solicitada não existe.");
    return { action: "static", pathname: decoded };
}

async function readJsonBody(request) {
    if (!request.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
        throw validationError("O servidor espera dados no formato JSON.");
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
            const error = validationError("Os dados enviados excedem o limite permitido.");
            error.statusCode = 413;
            throw error;
        }
        chunks.push(chunk);
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
        throw validationError("Os dados enviados não estão em um JSON válido.");
    }
}

function isLoopback(address) {
    return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

function isAllowedRequest(request, port) {
    if (!isLoopback(request.socket.remoteAddress)) return false;
    const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]);
    if (!allowedHosts.has(String(request.headers.host || "").toLowerCase())) return false;
    const origin = request.headers.origin;
    if (!origin || origin === "null") return !origin;
    try {
        const parsed = new URL(origin);
        return parsed.protocol === "http:" && allowedHosts.has(parsed.host.toLowerCase());
    } catch {
        return false;
    }
}

const MIME_TYPES = new Map([
    [".html", "text/html; charset=utf-8"],
    [".css", "text/css; charset=utf-8"],
    [".js", "text/javascript; charset=utf-8"],
    [".json", "application/json; charset=utf-8"],
    [".png", "image/png"],
    [".jpg", "image/jpeg"],
    [".jpeg", "image/jpeg"],
    [".svg", "image/svg+xml"],
    [".ico", "image/x-icon"]
]);

async function serveStatic(request, response, pathname, rootDirectory) {
    const decoded = pathname === "/" ? "/index.html" : pathname;
    const allowed = decoded === "/index.html" ||
        /^\/(?:css|scripts|dados|magens|imagens)\/[A-Za-z0-9._/-]+$/.test(decoded);
    if (!allowed || decoded.includes("..") || decoded.includes("\0")) {
        response.writeHead(404);
        response.end("Não encontrado.");
        return;
    }
    const filePath = path.resolve(rootDirectory, `.${decoded}`);
    const relative = path.relative(rootDirectory, filePath);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
        response.writeHead(404);
        response.end("Não encontrado.");
        return;
    }
    try {
        const stat = await fs.stat(filePath);
        if (!stat.isFile()) throw new Error("not_file");
        response.writeHead(200, {
            "Content-Type": MIME_TYPES.get(path.extname(filePath).toLowerCase()) || "application/octet-stream",
            "Content-Length": stat.size,
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff"
        });
        if (request.method === "HEAD") response.end();
        else await new Promise((resolve, reject) => {
            const stream = require("node:fs").createReadStream(filePath);
            stream.on("error", reject);
            response.on("close", resolve);
            stream.pipe(response);
            response.on("finish", resolve);
        });
    } catch {
        response.writeHead(404);
        response.end("Não encontrado.");
    }
}

function jsonResponse(response, statusCode, value) {
    const payload = JSON.stringify(value);
    response.writeHead(statusCode, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(payload),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
    });
    response.end(payload);
}

function createServer(options = {}) {
    const rootDirectory = path.resolve(options.rootDirectory || ROOT);
    const databasePath = path.join(rootDirectory, DATABASE_NAME);
    const imagesPath = path.join(rootDirectory, IMAGE_DIRECTORY);
    let queue = Promise.resolve();
    let ready = initializeStorage(rootDirectory);

    function withWorkbook(operation) {
        const current = queue.then(async () => {
            await ready;
            const workbook = await loadWorkbook(databasePath);
            const result = await operation(workbook);
            return result;
        });
        queue = current.catch(() => {});
        return current;
    }

    async function handleApi(request, response, route) {
        if (route.action === "health" && request.method === "GET") {
            await ready;
            jsonResponse(response, 200, { ok: true, database: DATABASE_NAME });
            return;
        }

        if (route.action === "clothing" && request.method === "GET") {
            const records = await withWorkbook(async workbook => {
                const { sheet, columns, changed } = ensureClothingSheet(workbook);
                if (changed) await writeWorkbook(workbook, databasePath);
                return readClothingRows(sheet, columns);
            });
            jsonResponse(response, 200, records);
            return;
        }

        if (route.action === "clothing" && request.method === "POST") {
            const data = validateClothingData(await readJsonBody(request));
            const result = await withWorkbook(async workbook => {
                const { sheet, columns } = ensureClothingSheet(workbook);
                const values = await prepareClothingImages(data, imagesPath);
                const record = { ...values, id: randomUUID() };
                    const rowNumber = sheet.rowCount + 1;
                    for (const field of CLOTHING_FIELDS) sheet.getCell(rowNumber, columns[field.key]).value = record[field.key];
                await writeWorkbook(workbook, databasePath);
                return record;
            });
            jsonResponse(response, 201, result);
            return;
        }

        if (route.action === "clothingRecord" && request.method === "PUT") {
            const data = validateClothingData(await readJsonBody(request));
            const result = await withWorkbook(async workbook => {
                const { sheet, columns } = ensureClothingSheet(workbook);
                const rowNumber = findRecordRow(sheet, route.id, columns.id);
                const values = await prepareClothingImages(data, imagesPath);
                const record = { ...values, id: route.id };
                for (const field of CLOTHING_FIELDS) sheet.getCell(rowNumber, columns[field.key]).value = record[field.key];
                await writeWorkbook(workbook, databasePath);
                return record;
            });
            jsonResponse(response, 200, result);
            return;
        }

        if (route.action === "clothingRecord" && request.method === "DELETE") {
            await withWorkbook(async workbook => {
                const { sheet, columns } = ensureClothingSheet(workbook);
                sheet.spliceRows(findRecordRow(sheet, route.id, columns.id), 1);
                await writeWorkbook(workbook, databasePath);
            });
            jsonResponse(response, 200, { ok: true });
            return;
        }

        if (route.action === "classes" && request.method === "GET") {
            const classes = await withWorkbook(workbook => readClasses(workbook.getWorksheet(CLASS_SHEET)));
            jsonResponse(response, 200, classes);
            return;
        }

        if (route.action === "classes" && request.method === "POST") {
            const definition = validateClassDefinition(await readJsonBody(request));
            const created = await withWorkbook(async workbook => {
                const classes = readClasses(workbook.getWorksheet(CLASS_SHEET));
                if (classes.some(item => normalizeHeader(item.nome) === normalizeHeader(definition.nome))) {
                    throw validationError("Já existe uma classe com esse nome.");
                }
                const id = randomUUID();
                const sheetName = `OBJ_${id.replace(/-/g, "").slice(0, 27)}`;
                const sheet = workbook.addWorksheet(sheetName);
                sheet.getRow(1).values = ["id", ...definition.campos.map(field => field.id)];
                const metadata = workbook.getWorksheet(CLASS_SHEET);
                metadata.addRow([id, definition.nome, JSON.stringify(definition.campos), sheetName]);
                await writeWorkbook(workbook, databasePath);
                return { id, nome: definition.nome, campos: definition.campos, aba: sheetName };
            });
            jsonResponse(response, 201, created);
            return;
        }

        if (route.action === "classItems" && request.method === "GET") {
            const records = await withWorkbook(workbook => readClassItems(getClass(workbook, route.classId)));
            jsonResponse(response, 200, records);
            return;
        }

        if (route.action === "classItems" && request.method === "POST") {
            const body = await readJsonBody(request);
            const created = await withWorkbook(async workbook => {
                const definition = getClass(workbook, route.classId);
                const values = await prepareClassImages(definition, validateClassValues(definition, body.values), imagesPath);
                const record = { id: randomUUID(), values };
                definition.sheet.addRow([record.id, ...definition.campos.map(field => values[field.id] || "")]);
                await writeWorkbook(workbook, databasePath);
                return record;
            });
            jsonResponse(response, 201, created);
            return;
        }

        if (route.action === "classItem" && request.method === "PUT") {
            const body = await readJsonBody(request);
            const updated = await withWorkbook(async workbook => {
                const definition = getClass(workbook, route.classId);
                const rowNumber = findRecordRow(definition.sheet, route.id);
                const values = await prepareClassImages(definition, validateClassValues(definition, body.values), imagesPath);
                definition.sheet.getRow(rowNumber).values = [route.id, ...definition.campos.map(field => values[field.id] || "")];
                await writeWorkbook(workbook, databasePath);
                return { id: route.id, values };
            });
            jsonResponse(response, 200, updated);
            return;
        }

        if (route.action === "classItem" && request.method === "DELETE") {
            await withWorkbook(async workbook => {
                const definition = getClass(workbook, route.classId);
                definition.sheet.spliceRows(findRecordRow(definition.sheet, route.id), 1);
                await writeWorkbook(workbook, databasePath);
            });
            jsonResponse(response, 200, { ok: true });
            return;
        }

        throw notFoundError("A operação solicitada não existe.");
    }

    return http.createServer(async (request, response) => {
        try {
            const host = String(request.headers.host || "");
            const fallbackPort = Number(options.port ?? DEFAULT_PORT);
            const actualPort = serverPort(request, fallbackPort);
            if (!isAllowedRequest(request, actualPort)) {
                jsonResponse(response, 403, { error: "A aplicação aceita apenas conexões locais." });
                return;
            }
            const url = new URL(request.url, `http://${host}`);
            const route = parseRoute(url.pathname);
            if (route.action === "static" && (request.method === "GET" || request.method === "HEAD")) {
                await serveStatic(request, response, route.pathname, rootDirectory);
                return;
            }
            await handleApi(request, response, route);
        } catch (error) {
            const status = Number.isInteger(error.statusCode) ? error.statusCode : 500;
            if (status >= 500) console.error("Erro no servidor local:", error.message);
            if (!response.headersSent) jsonResponse(response, status, { error: status === 500
                ? "Ocorreu um erro ao acessar o banco local. Confira o terminal do servidor."
                : error.message });
            else response.destroy();
        }
    });
}

function serverPort(request, fallbackPort) {
    const host = String(request.headers.host || "");
    const match = host.match(/:(\d+)$/);
    return match ? Number(match[1]) : fallbackPort;
}

async function main() {
    const port = Number(process.env.PORT || DEFAULT_PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("A porta do servidor local é inválida.");
    await initializeStorage(ROOT);
    const server = createServer({ rootDirectory: ROOT, port });
    server.listen(port, DEFAULT_HOST, () => {
        console.log(`Acervo local pronto: http://127.0.0.1:${port}`);
        console.log(`Banco Excel: ${path.join(ROOT, DATABASE_NAME)}`);
    });
    server.on("error", error => {
        console.error("Não foi possível iniciar o servidor local:", error.message);
        process.exitCode = 1;
    });
}

if (require.main === module) {
    main().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}

module.exports = { createServer, initializeStorage, normalizeHeader };
