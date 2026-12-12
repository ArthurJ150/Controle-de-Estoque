<?php
declare(strict_types=1);

function validarCampos(mixed $campos): array
{
    exigir(is_array($campos) && array_is_list($campos) && count($campos) >= 1 && count($campos) <= 30,
        'Adicione de 1 a 30 campos à classe.');
    $resultado = [];
    foreach ($campos as $i => $campo) {
        $id = 'campo_' . ($i + 1);
        exigir(is_array($campo) && ($campo['id'] ?? null) === $id, 'Identificador de campo inválido.');
        $tipo = $campo['tipo'] ?? '';
        exigir(in_array($tipo, ['texto','texto_longo','numero','data','selecao','imagem'], true), 'Tipo de campo inválido.');
        $item = [
            'id' => $id, 'rotulo' => texto($campo['rotulo'] ?? '', 'Pergunta ou informação', 80, true),
            'tipo' => $tipo, 'obrigatorio' => ($campo['obrigatorio'] ?? false) === true
        ];
        if ($tipo === 'selecao') {
            $opcoes = $campo['opcoes'] ?? [];
            exigir(is_array($opcoes) && array_is_list($opcoes) && count($opcoes) >= 1 && count($opcoes) <= 50,
                'Informe de 1 a 50 opções por campo de seleção.');
            $item['opcoes'] = array_map(fn($v) => texto($v, 'Opção', 100, true), $opcoes);
            exigir(count(array_unique(array_map('normalizar', $item['opcoes']))) === count($opcoes),
                'As opções de cada campo de seleção devem ser únicas.');
        }
        $resultado[] = $item;
    }
    return $resultado;
}

function categoriaPersonalizada(mysqli $conn, mixed $id, bool $bloquear = false): array
{
    $id = identificador($id);
    exigir($id !== ROUPAS, 'A classe Roupas possui um cadastro próprio.');
    $categoria = linha($conn, 'SELECT id_categoria, categoria, campos FROM categoria WHERE id_categoria = ?'
        . ($bloquear ? ' FOR UPDATE' : ''), [$id]);
    exigir($categoria !== null, 'A classe selecionada não existe. Atualize a lista de classes.', 404);
    $categoria['campos'] = json_decode($categoria['campos'], true, flags: JSON_THROW_ON_ERROR);
    return $categoria;
}

function listarCategorias(mysqli $conn, bool $incluirRoupas): array
{
    $linhas = $conn->query('SELECT id_categoria AS id, categoria AS nome, campos, revisao FROM categoria ' .
        ($incluirRoupas ? '' : 'WHERE id_categoria <> 1 ') . 'ORDER BY categoria');
    $estoque = [];
    if ($incluirRoupas) {
        $totais = $conn->query("SELECT id_categoria, COUNT(*) AS registros, SUM(quantidade) AS total,
            SUM(IF(situacao='disponivel',quantidade,0)) AS disponiveis,
            SUM(IF(situacao='emprestado',quantidade,0)) AS emprestados,
            SUM(IF(situacao='vendido',quantidade,0)) AS vendidos FROM objeto GROUP BY id_categoria");
        foreach ($totais as $item) $estoque[$item['id_categoria']] = array_map('intval', $item);
    }
    $classes = [];
    foreach ($linhas as $linha) {
        if ($incluirRoupas) {
            $linha += $estoque[$linha['id']] ?? ['registros'=>0, 'total'=>0, 'disponiveis'=>0, 'emprestados'=>0, 'vendidos'=>0];
            unset($linha['id_categoria']);
        }
        $linha['id'] = (int)$linha['id'] === ROUPAS ? 'roupas' : (string)$linha['id'];
        $linha['campos'] = json_decode($linha['campos'], true, flags: JSON_THROW_ON_ERROR);
        $classes[] = $linha;
    }
    return $classes;
}

function salvarCategoria(mysqli $conn, array $dados, bool $nova): array
{
    $nome = texto($dados['nome'] ?? '', 'Nome da classe', 60, true);
    $chave = normalizar($nome);
    exigir($chave !== '' && $chave !== 'roupas', 'Escolha um nome de classe diferente de Roupas, com letras ou números.');
    if ($nova) {
        $campos = validarCampos($dados['campos'] ?? null);
        $conn->execute_query('INSERT INTO categoria (categoria, chave, campos) VALUES (?, ?, ?)',
            [$nome, $chave, jsonBanco($campos)]);
        return ['id' => (string)$conn->insert_id];
    }
    $classe = categoriaPersonalizada($conn, $dados['classId'] ?? null, true);
    $conn->execute_query('UPDATE categoria SET categoria=?, chave=?, revisao=revisao+1 WHERE id_categoria=?',
        [$nome, $chave, $classe['id_categoria']]);
    return ['id' => (string)$classe['id_categoria']];
}

function excluirCategoria(mysqli $conn, array $dados): array
{
    $classe = categoriaPersonalizada($conn, $dados['classId'] ?? null, true);
    $id = $classe['id_categoria'];
    exigir(!linha($conn, 'SELECT id_objeto FROM objeto WHERE id_categoria=? LIMIT 1', [$id]),
        'Só é possível excluir uma classe vazia.', 409);
    $conn->execute_query('DELETE FROM categoria WHERE id_categoria=?', [$id]);
    return [];
}
