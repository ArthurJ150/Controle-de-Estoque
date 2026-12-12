<?php
declare(strict_types=1);

function iniciarSessao(): void
{
    session_name('circolo_acervo_v4');
    session_start([
        'use_strict_mode' => 1, 'use_only_cookies' => 1,
        'cookie_httponly' => true, 'cookie_samesite' => 'Strict',
        'cookie_secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'cookie_path' => rtrim(dirname($_SERVER['SCRIPT_NAME']), '/\\') . '/'
    ]);
}

function comPapel(array $usuario): array
{
    $usuario['administrador'] = (bool)$usuario['administrador'];
    $usuario['papel'] = $usuario['administrador'] ? 'administrador' :
        ($usuario['somente_leitura'] ? 'consulta' : 'operador');
    unset($usuario['somente_leitura']);
    return $usuario;
}

function perfil(mysqli $conn, bool $bloquear = false): array
{
    $usuario = linha($conn, 'SELECT id_Usuario AS id, nome, categoria, administrador, somente_leitura FROM usuarios
        WHERE id_Usuario=? AND versao=?' . ($bloquear ? ' LOCK IN SHARE MODE' : ''), [$_SESSION['id'] ?? 0, $_SESSION['versao'] ?? 0]);
    exigir($usuario !== null, 'Entre para acessar o acervo.', 401);
    return comPapel($usuario);
}

function exigirAdministrador(?array $usuario): void
{
    exigir(!empty($usuario['administrador']), 'Esta operação exige um administrador.', 403);
}

function logarUsuario(mysqli $conn, array $dados): array
{
    $nome = texto($dados['nome'] ?? '', 'Nome', 100, true);
    $usuario = linha($conn, 'SELECT id_Usuario, senha, versao FROM usuarios WHERE nome=?', [$nome]);
    $senha = $dados['senha'] ?? '';
    exigir($usuario && is_string($senha) && password_verify($senha, $usuario['senha']), 'Nome ou senha incorretos.', 401);
    session_regenerate_id(true);
    $_SESSION = ['id' => $usuario['id_Usuario'], 'versao' => $usuario['versao']];
    return perfil($conn);
}

function listarUsuarios(mysqli $conn, ?array $atual): array
{
    exigirAdministrador($atual);
    $usuarios = [];
    foreach ($conn->query('SELECT id_Usuario AS id, nome, categoria, administrador, somente_leitura, versao AS revisao FROM usuarios ORDER BY nome') as $usuario) {
        $usuarios[] = comPapel($usuario);
    }
    return $usuarios;
}

function salvarUsuario(mysqli $conn, ?array $atual, array $dados, ?int $id, bool $ativar = false): array
{
    if ($ativar) {
        linha($conn, 'SELECT id_categoria FROM categoria WHERE id_categoria=1 FOR UPDATE');
        exigir(!linha($conn, 'SELECT id_Usuario FROM usuarios LIMIT 1 FOR UPDATE'), 'O login já foi ativado.', 409);
    } else {
        exigirAdministrador($atual);
    }
    $nome = texto($dados['nome'] ?? '', 'Nome', 100, true);
    $funcao = texto($dados['categoria'] ?? '', 'Função', 100, true);
    $papel = $ativar ? 'administrador' : ($dados['papel'] ?? 'operador');
    exigir(in_array($papel, ['administrador','operador','consulta'], true), 'Escolha um perfil válido.');
    $admin = $papel === 'administrador';
    $consulta = (int)($papel === 'consulta');
    $senha = $dados['senha'] ?? '';
    exigir(is_string($senha), 'Senha inválida.');
    if ($id === null || $senha !== '') {
        exigir(mb_strlen($senha, 'UTF-8') >= 8 && strlen($senha) <= 72 && !str_contains($senha, "\0"),
            'Use uma senha de pelo menos 8 caracteres e no máximo 72 bytes.');
        $hash = password_hash($senha, PASSWORD_DEFAULT);
    }
    if ($id === null) {
        $conn->execute_query('INSERT INTO usuarios (nome, categoria, senha, administrador, somente_leitura) VALUES (?, ?, ?, ?, ?)',
            [$nome, $funcao, $hash, (int)$admin, $consulta]);
        return ['id' => (string)$conn->insert_id];
    }
    $proprio = $id === (int)$atual['id'];
    exigir(!$proprio || $admin, 'Você não pode remover sua própria permissão de administrador.');
    $original = linha($conn, 'SELECT senha, versao FROM usuarios WHERE id_Usuario=? FOR UPDATE', [$id]);
    exigir($original !== null, 'Usuário não encontrado.', 404);
    $conn->execute_query('UPDATE usuarios SET nome=?, categoria=?, senha=?, administrador=?, somente_leitura=?, versao=versao+1 WHERE id_Usuario=?',
        [$nome, $funcao, $hash ?? $original['senha'], (int)$admin, $consulta, $id]);
    return ['id' => (string)$id];
}

function excluirUsuario(mysqli $conn, ?array $atual, int $id): array
{
    exigirAdministrador($atual);
    exigir($id !== (int)$atual['id'], 'Você não pode excluir sua própria conta.');
    $conn->execute_query('DELETE FROM usuarios WHERE id_Usuario=?', [$id]);
    exigir($conn->affected_rows === 1, 'Usuário não encontrado.', 404);
    return [];
}
