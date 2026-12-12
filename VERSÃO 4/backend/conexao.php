<?php
declare(strict_types=1);

const ROUPAS = 1;

function nomeBanco(): string
{
    return getenv('ACERVO_TESTE') === '1' ? 'controle_de_estoque_v4_teste' : 'controle_de_estoque_v4';
}

// A conexão do projeto base foi isolada em um banco novo, inclusive nos testes.
function conectar(): mysqli
{
    mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
    $porta = (int)(getenv('ACERVO_PORTA') ?: 3306);
    $usuario = getenv('ACERVO_USUARIO') ?: 'root';
    $senha = getenv('ACERVO_SENHA') === false ? '' : getenv('ACERVO_SENHA');
    $banco = nomeBanco();
    $conn = new mysqli('127.0.0.1', $usuario, $senha, '', $porta);
    $conn->set_charset('utf8mb4');
    try {
        $conn->select_db($banco);
    } catch (mysqli_sql_exception $erro) {
        if ($erro->getCode() !== 1049) throw $erro;
        $conn->query("CREATE DATABASE IF NOT EXISTS $banco CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $conn->select_db($banco);
    }

    try {
        $pronto = $conn->query("SELECT id_categoria FROM categoria WHERE id_categoria = 1 AND chave = 'roupas'")->num_rows;
    } catch (mysqli_sql_exception $erro) {
        if ($erro->getCode() !== 1146) throw $erro;
        $pronto = false;
    }
    if (!$pronto) {
        $sql = file_get_contents(__DIR__ . '/controle_de_estoque.sql');
        $conn->multi_query($sql);
        while ($conn->more_results()) $conn->next_result();
    }
    try {
        $atualizado = $conn->query('SELECT id FROM sincronizacao WHERE id=1')->num_rows;
    } catch (mysqli_sql_exception $erro) {
        if ($erro->getCode() !== 1146) throw $erro;
        $atualizado = false;
    }
    if (!$atualizado) {
        $conn->multi_query(file_get_contents(__DIR__ . '/multiusuario.sql'));
        while ($conn->more_results()) $conn->next_result();
    }
    return $conn;
}

function linha(mysqli $conn, string $sql, array $parametros = []): ?array
{
    return $conn->execute_query($sql, $parametros)->fetch_assoc();
}

function transacao(mysqli $conn, callable $operacao): mixed
{
    $conn->begin_transaction();
    try {
        $resultado = $operacao();
        $conn->commit();
        return $resultado;
    } catch (Throwable $erro) {
        $conn->rollback();
        throw $erro;
    }
}
