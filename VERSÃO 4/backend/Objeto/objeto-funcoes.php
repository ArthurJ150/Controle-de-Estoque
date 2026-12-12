<?php
declare(strict_types=1);

require_once __DIR__ . '/fotos.php';

function validarRoupa(array $dados): array
{
    $campos = [
        'tipo' => ['Tipo', 100, true], 'cor' => ['Cor', 50, true],
        'tamanho' => ['Tamanho', 30, true], 'descricao' => ['Descrição e observações', 1000, true],
        'tipoPosse' => ['Posse ou empréstimo', 40, true], 'duracaoPosse' => ['Duração da posse', 100],
        'responsavel' => ['Responsável atual', 100], 'cpf' => ['CPF', 14],
        'telefone' => ['Telefone', 15], 'email' => ['Email', 254], 'endereco' => ['Endereço', 250]
    ];
    $valores = [];
    foreach ($campos as $chave => $regra) $valores[$chave] = texto($dados[$chave] ?? '', ...$regra);
    exigir(in_array($valores['tipoPosse'], ['Disponível', 'Empréstimo para evento único', 'Empréstimo para temporada'], true),
        'Selecione uma opção válida para posse ou empréstimo.');
    if ($valores['tipoPosse'] === 'Disponível') {
        foreach (['responsavel','telefone','cpf','email','endereco','duracaoPosse'] as $campo) {
            exigir($valores[$campo] === '', 'Não informe responsável ou duração para uma roupa disponível.');
        }
    } else {
        exigir($valores['responsavel'] !== '' && $valores['telefone'] !== '', 'Informe o responsável e o telefone para o empréstimo.');
        exigir(preg_match('/^[0-9()+.\s-]+$/D', $valores['telefone']) &&
            preg_match('/^\d{10,11}$/D', preg_replace('/\D/', '', $valores['telefone'])),
            'Informe o DDD e o telefone com 10 ou 11 números.');
        exigir($valores['email'] === '' || preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]+$/D', $valores['email']),
            'Informe um email válido.');
    }
    return $valores;
}

function validarValores(array $campos, mixed $dados): array
{
    exigir(is_array($dados), 'Os dados do registro são inválidos.');
    $valores = $fotos = [];
    foreach ($campos as $campo) {
        $id = $campo['id'];
        $tipo = $campo['tipo'];
        $rotulo = $campo['rotulo'];
        $limite = match ($tipo) {
            'texto' => 500, 'imagem' => 2 * 1024 * 1024, default => 5000
        };
        $valor = texto($dados[$id] ?? '', $rotulo, $limite, $campo['obrigatorio']);
        if ($tipo === 'imagem') {
            $fotos[$id] = $valor;
            continue;
        }
        if ($valor !== '') {
            if ($tipo === 'numero') {
                exigir(is_numeric($valor) && is_finite((float)$valor), "Informe um número válido em \"$rotulo\".");
            } elseif ($tipo === 'data') {
                exigir(preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $valor, $partes) &&
                    checkdate((int)$partes[2], (int)$partes[3], (int)$partes[1]), "Informe uma data válida em \"$rotulo\".");
            } elseif ($tipo === 'selecao') {
                exigir(in_array($valor, $campo['opcoes'], true), "Selecione uma opção válida em \"$rotulo\".");
            }
        }
        $valores[$id] = $valor;
    }
    return [$valores, $fotos];
}

function listarRoupas(mysqli $conn): array
{
    $fotos = fotosCategoria($conn, ROUPAS);
    $linhas = $conn->query('SELECT o.id_objeto AS id, o.revisao, o.nome AS tipo, r.tamanho, r.descricao, r.cor,
        r.responsavel, r.cpf, r.telefone, r.email, r.endereco, r.tipoPosse, r.duracaoPosse
        FROM objeto o JOIN roupa r ON r.id_objeto=o.id_objeto WHERE o.id_categoria=1 ORDER BY o.id_objeto');
    $roupas = [];
    foreach ($linhas as $linha) {
        $linha['id'] = (string)$linha['id'];
        $linha['imagens'] = $fotos[$linha['id']]['imagens'] ?? '';
        $roupas[] = $linha;
    }
    return $roupas;
}

function listarItens(mysqli $conn, mixed $classeId): array
{
    $classe = categoriaPersonalizada($conn, $classeId);
    $id = (int)$classe['id_categoria'];
    $fotos = fotosCategoria($conn, $id);
    $linhas = $conn->execute_query('SELECT id_objeto, revisao, quantidade, situacao, valores FROM objeto
        WHERE id_categoria=? ORDER BY id_objeto', [$id]);
    $itens = [];
    foreach ($linhas as $linha) {
        $valores = json_decode($linha['valores'], true, flags: JSON_THROW_ON_ERROR);
        foreach ($classe['campos'] as $campo) {
            if ($campo['tipo'] === 'imagem') $valores[$campo['id']] = $fotos[$linha['id_objeto']][$campo['id']] ?? '';
        }
        $itens[] = ['id' => (string)$linha['id_objeto'], 'revisao' => (int)$linha['revisao'], 'values' => $valores,
            'quantidade' => (int)$linha['quantidade'], 'situacao' => $linha['situacao']];
    }
    return $itens;
}

function localizarObjeto(mysqli $conn, int $id, int $categoria): void
{
    exigir((bool)linha($conn, 'SELECT id_objeto FROM objeto WHERE id_objeto=? AND id_categoria=? FOR UPDATE',
        [$id, $categoria]), 'O registro não existe neste acervo. Atualize a lista.', 404);
}

function salvarObjeto(mysqli $conn, array $dados, bool $roupa, ?int $id): array
{
    if ($roupa) {
        $r = validarRoupa($dados);
        $categoria = ROUPAS;
        $nome = $r['tipo'];
        $quantidade = 1;
        $situacao = $r['tipoPosse'] === 'Disponível' ? 'disponivel' : 'emprestado';
        $valores = [];
        $fotos = ['imagens' => $dados['imagens'] ?? ''];
    } else {
        $classe = categoriaPersonalizada($conn, $dados['classId'] ?? null, true);
        $categoria = (int)$classe['id_categoria'];
        [$valores, $fotos] = validarValores($classe['campos'], $dados['values'] ?? null);
        $preenchidos = array_filter($valores, fn($v) => $v !== '');
        $nome = mb_substr($preenchidos ? reset($preenchidos) : $classe['categoria'], 0, 150, 'UTF-8');
        $quantidade = $dados['quantidade'] ?? 1;
        $situacao = $dados['situacao'] ?? 'disponivel';
        exigir(is_int($quantidade) && $quantidade >= 0 && $quantidade <= 2147483647, 'Informe uma quantidade inteira válida.');
        exigir(in_array($situacao, ['disponivel','emprestado','vendido'], true), 'Situação do objeto inválida.');
    }

    $parametros = [$nome, $quantidade, $situacao, jsonBanco($valores), $categoria];
    $novo = $id === null;
    if ($novo) {
        $conn->execute_query('INSERT INTO objeto (nome, quantidade, situacao, valores, id_categoria) VALUES (?,?,?,?,?)', $parametros);
        $id = (int)$conn->insert_id;
    } else {
        localizarObjeto($conn, $id, $categoria);
        $conn->execute_query('UPDATE objeto SET nome=?, quantidade=?, situacao=?, valores=?, revisao=revisao+1 WHERE id_categoria=? AND id_objeto=?',
            [...$parametros, $id]);
    }
    if ($roupa) {
        $sql = $novo
            ? 'INSERT INTO roupa (tamanho, descricao, cor, responsavel, cpf, telefone, email, endereco, tipoPosse, duracaoPosse, id_objeto)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)'
            : 'UPDATE roupa SET tamanho=?, descricao=?, cor=?, responsavel=?, cpf=?, telefone=?, email=?, endereco=?, tipoPosse=?, duracaoPosse=?
                WHERE id_objeto=?';
        $conn->execute_query($sql, [$r['tamanho'], $r['descricao'], $r['cor'], $r['responsavel'], $r['cpf'], $r['telefone'],
            $r['email'], $r['endereco'], $r['tipoPosse'], $r['duracaoPosse'], $id]);
    }
    foreach ($fotos as $campo => $valor) salvarFoto($conn, $id, $campo, $valor);
    return ['id' => (string)$id];
}

function excluirObjeto(mysqli $conn, int $id, bool $roupa, array $dados): array
{
    $categoria = $roupa ? ROUPAS : (int)categoriaPersonalizada($conn, $dados['classId'] ?? null, true)['id_categoria'];
    localizarObjeto($conn, $id, $categoria);
    $conn->execute_query('DELETE FROM objeto WHERE id_objeto=? AND id_categoria=?', [$id, $categoria]);
    return [];
}
