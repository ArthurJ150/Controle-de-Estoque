<?php
declare(strict_types=1);

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cross-Origin-Resource-Policy: same-origin');
header('Cache-Control: no-store');

require_once __DIR__ . '/../backend/conexao.php';
require_once __DIR__ . '/../backend/validacao.php';
require_once __DIR__ . '/../backend/Categoria/categoria-funcoes.php';
require_once __DIR__ . '/../backend/Objeto/objeto-funcoes.php';
require_once __DIR__ . '/../backend/Usuario/user-funcoes.php';

require_once __DIR__ . '/../backend/movimentacoes.php';

function acessoLocal(): bool
{
    return in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1','::1'], true);
}

function origemPermitida(): bool
{
    $host = strtolower($_SERVER['HTTP_HOST'] ?? '');
    if (acessoLocal() && preg_match('/^(localhost|127\\.0\\.0\\.1|\\[::1\\])(:\\d+)?$/D', $host)) return true;
    // O Apache restringe a sub-rede. A aplicação aceita somente o host configurado e HTTPS.
    $permitido = strtolower(trim((string)getenv('ACERVO_HOST')));
    return $permitido !== '' && $host === $permitido && !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
}

function responder(int $status, array $resultado): never
{
    http_response_code($status);
    $json = json_encode($resultado, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    header('Content-Length: ' . strlen($json));
    echo $json;
    exit;
}

function executarPost(mysqli $conn, array $pedido): array
{
    $acao = $pedido['action'] ?? '';
    $dados = $pedido['payload'] ?? [];
    exigir(is_array($dados), 'Os dados enviados são inválidos.');
    $id = $pedido['id'] ?? null;
    if ($acao === 'login') return logarUsuario($conn, $dados);
    if ($acao === 'logout') {
        $_SESSION = [];
        session_destroy();
        return [];
    }
    exigir(is_string($acao), 'Operação inválida.', 400);
    $resultado = transacao($conn, function () use ($conn, $acao, $dados, $id) {
        $ativar = $acao === 'activate';
        if ($ativar) {
            exigir(acessoLocal(), 'Crie o primeiro administrador no próprio servidor.', 403);
            $usuario = null;
        } else {
            $usuario = perfil($conn, true);
            autorizarGravacao($usuario, $acao);
        }
        $tipo = tipoEntidade($acao);
        $novo = $ativar || str_starts_with($acao, 'create');
        $antes = null;
        if (!$novo) {
            exigir(in_array($acao, ['update','delete','updateItem','deleteItem','renameClass','deleteClass','updateUser','deleteUser'], true),
                'Operação desconhecida.', 400);
            $alvo = identificador($tipo === 'Classe' ? ($dados['classId'] ?? null) : $id);
            $antes = lerAlvo($conn, $tipo, $alvo, $dados);
            verificarRevisao($antes, $dados);
        }
        $retorno = match ($acao) {
            'create' => salvarObjeto($conn, $dados, true, null),
            'update' => salvarObjeto($conn, $dados, true, identificador($id)),
            'delete' => excluirObjeto($conn, identificador($id), true, $dados),
            'createClass' => salvarCategoria($conn, $dados, true),
            'renameClass' => salvarCategoria($conn, $dados, false),
            'deleteClass' => excluirCategoria($conn, $dados),
            'createItem' => salvarObjeto($conn, $dados, false, null),
            'updateItem' => salvarObjeto($conn, $dados, false, identificador($id)),
            'deleteItem' => excluirObjeto($conn, identificador($id), false, $dados),
            'activate' => salvarUsuario($conn, $usuario, $dados, null, true),
            'createUser' => salvarUsuario($conn, $usuario, $dados, null),
            'updateUser' => salvarUsuario($conn, $usuario, $dados, identificador($id)),
            'deleteUser' => excluirUsuario($conn, $usuario, identificador($id)),
            default => throw new ErroAcervo('Operação desconhecida.', 400)
        };
        if ($novo) $alvo = (int)$retorno['id'];
        $depois = str_starts_with($acao, 'delete') ? null : lerAlvo($conn, $tipo, $alvo, $dados);
        $autor = $usuario ?? ['id' => $alvo, 'nome' => $depois['titulo']];
        gravarHistorico($conn, $autor, $tipo, $alvo, $antes, $depois);
        if ($depois) $retorno['revisao'] = (int)$depois['revisao'];
        return $retorno;
    });
    if ($acao === 'activate') return logarUsuario($conn, $dados);
    if ($acao === 'updateUser' && (int)$_SESSION['id'] === (int)$id) $_SESSION['versao']++;
    return $resultado;
}

try {
    exigir(origemPermitida(), 'Endereço de acesso ao acervo não autorizado.', 403);
    $metodo = $_SERVER['REQUEST_METHOD'];
    exigir(in_array($metodo, ['GET','POST'], true), 'Método não permitido.', 405);
    $foto = $metodo === 'GET' && isset($_GET['foto']);
    exigir($foto || ($_SERVER['HTTP_X_ACERVO'] ?? '') === '4', 'Abra o acervo pelo servidor local.', 403);
    if ($metodo === 'POST') {
        exigir(strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) === 'application/json',
            'Use o formato JSON.', 415);
        exigir((int)($_SERVER['CONTENT_LENGTH'] ?? 0) <= 64 * 1024 * 1024, 'O envio excede 64 MB.', 413);
        try {
            $pedido = json_decode(file_get_contents('php://input'), true, 16, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new ErroAcervo('Os dados enviados não são válidos. Confira o tamanho das imagens.', 400);
        }
        exigir(is_array($pedido), 'Envio inválido.', 400);
    }
    $conn = conectar();
    iniciarSessao();
    if ($metodo === 'POST') {
        $dados = executarPost($conn, $pedido);
    } else {
        if (!$foto && ($_GET['action'] ?? '') === 'session' && !linha($conn, 'SELECT id_Usuario FROM usuarios LIMIT 1')) {
            responder(200, ['ok'=>true, 'data'=>['configurar'=>true, 'local'=>acessoLocal()]]);
        }
        $usuario = perfil($conn);
        session_write_close();
        if ($foto) exibirFoto($conn, $_GET['foto']);
        $dados = transacao($conn, fn() => match ($_GET['action'] ?? '') {
            'list' => listarRoupas($conn),
            'classes' => listarCategorias($conn, false),
            'inventory' => listarCategorias($conn, true),
            'items' => listarItens($conn, $_GET['classId'] ?? null),
            'profile' => $usuario,
            'session' => ['usuario'=>$usuario, 'revisao'=>linha($conn, 'SELECT revisao FROM sincronizacao WHERE id=1')['revisao']],
            'history' => historico($conn, $usuario, $_GET),
            'users' => listarUsuarios($conn, $usuario),
            default => throw new ErroAcervo('Consulta desconhecida.', 400)
        });
    }
    responder(200, ['ok' => true, 'data' => $dados]);
} catch (ErroAcervo $erro) {
    responder($erro->getCode(), ['ok' => false, 'error' => $erro->getMessage()]);
} catch (mysqli_sql_exception $erro) {
    $mensagem = match ($erro->getCode()) {
        1062 => 'Já existe um cadastro com esse nome.',
        1044, 1045, 1142 => 'Confira o usuário, a senha e as permissões do MySQL local.',
        2002, 2003 => 'Não foi possível conectar ao banco local. Inicie o MySQL no XAMPP e atualize a página.',
        1205, 1213 => 'O banco está ocupado. Atualize a lista e tente novamente.',
        default => 'Não foi possível concluir a operação no banco local.'
    };
    error_log('Acervo V4 / MySQL ' . $erro->getCode() . ' / ' . basename($erro->getFile()) . ':' . $erro->getLine());
    responder($erro->getCode() === 1062 ? 409 : 503, ['ok' => false, 'error' => $mensagem]);
} catch (Throwable $erro) {
    error_log('Acervo V4 / ' . get_class($erro) . ' / ' . basename($erro->getFile()) . ':' . $erro->getLine());
    responder(500, ['ok' => false, 'error' => 'Erro no servidor local. Confira a configuração do PHP e do MySQL.']);
}
