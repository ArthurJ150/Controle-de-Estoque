<?php
declare(strict_types=1);

function autorizarGravacao(array $usuario, string $acao): void
{
    if (in_array($acao, ['create','update','createItem','updateItem'], true)) {
        exigir($usuario['papel'] !== 'consulta', 'O perfil Consulta permite apenas visualizar e pesquisar.', 403);
    } else {
        exigir($usuario['administrador'], 'Esta operação exige um administrador.', 403);
    }
}

function tipoEntidade(string $acao): string
{
    return match ($acao) {
        'createClass','renameClass','deleteClass' => 'Classe',
        'activate','createUser','updateUser','deleteUser' => 'Usuário',
        'createItem','updateItem','deleteItem' => 'Item',
        default => 'Roupa'
    };
}

function lerAlvo(mysqli $conn, string $tipo, int $id, array $dados): array
{
    $registro = match ($tipo) {
        'Classe' => linha($conn, 'SELECT revisao, categoria AS titulo FROM categoria WHERE id_categoria=? FOR UPDATE', [$id]),
        'Usuário' => linha($conn, 'SELECT versao AS revisao, nome AS titulo FROM usuarios WHERE id_Usuario=? FOR UPDATE', [$id]),
        default => linha($conn, 'SELECT o.revisao, o.nome AS titulo, o.situacao, c.categoria AS classe
            FROM categoria c JOIN objeto o ON c.id_categoria=o.id_categoria
            WHERE o.id_objeto=? AND o.id_categoria=? FOR UPDATE', [$id,
                $tipo === 'Roupa' ? ROUPAS : identificador($dados['classId'] ?? null)])
    };
    exigir($registro !== null, 'O registro não existe mais neste acervo. Atualize a lista.', 404);
    return $registro;
}

function verificarRevisao(array $registro, array $dados): void
{
    exigir(isset($dados['revisao']), 'Falta a versão do registro. Reabra o cadastro antes de continuar.', 409);
    exigir(identificador($dados['revisao']) === (int)$registro['revisao'],
        'Outra pessoa já alterou este registro. Sua operação foi cancelada. Confira a versão atual antes de editar novamente.', 409);
}

function gravarHistorico(mysqli $conn, array $autor, string $tipo, int $id, ?array $antes, ?array $depois): void
{
    $alvo = $depois ?? $antes;
    $situacao = $depois['situacao'] ?? null;
    $anterior = $antes['situacao'] ?? null;
    $operacoes = [$antes === null ? 'Cadastro' : ($depois === null ? 'Exclusão' : 'Edição')];
    if ($anterior !== 'emprestado' && $situacao === 'emprestado') $operacoes[] = 'Empréstimo';
    if ($anterior === 'emprestado' && $situacao === 'disponivel') $operacoes[] = 'Devolução';
    foreach ($operacoes as $operacao) {
        $conn->execute_query('INSERT INTO historico (instante,autor_id,autor,operacao,tipo,alvo,classe,titulo)
            VALUES (UTC_TIMESTAMP(6),?,?,?,?,?,?,?)', [$autor['id'], $autor['nome'], $operacao, $tipo,
            $id, $alvo['classe'] ?? '', $alvo['titulo']]);
    }
    // O contador avança no mesmo commit que o cadastro, inclusive com gravações simultâneas.
    $conn->query('UPDATE sincronizacao SET revisao=revisao+1 WHERE id=1');
}

function historico(mysqli $conn, array $usuario, array $filtros): array
{
    exigirAdministrador($usuario);
    $sql = 'SELECT id, instante, autor_id, autor, operacao, tipo, alvo, classe, titulo FROM historico WHERE 1=1';
    $parametros = [];
    if (!empty($filtros['antes'])) {
        $sql .= ' AND id < ?';
        $parametros[] = identificador($filtros['antes']);
    }
    if (!empty($filtros['alvo'])) {
        $sql .= ' AND alvo = ?';
        $parametros[] = identificador($filtros['alvo']);
    }
    $lista = $conn->execute_query($sql . ' ORDER BY id DESC LIMIT 51', $parametros)->fetch_all(MYSQLI_ASSOC);
    $mais = count($lista) > 50;
    if ($mais) array_pop($lista);
    return ['registros' => $lista, 'mais' => $mais];
}
