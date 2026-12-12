<?php
declare(strict_types=1);

// Executado somente pelo agendador, fora do diretório servido pelo Apache.
if (PHP_SAPI !== 'cli') exit;
require_once __DIR__ . '/conexao.php';

function destino(string $pasta): string
{
    $real = realpath($pasta);
    if (!$real || !is_dir($real) || !is_writable($real)) {
        throw new RuntimeException('Destino de backup ausente ou sem permissão de gravação.');
    }
    $chave = strtolower(str_replace('\\', '/', $real) . '/');
    foreach ([dirname(__DIR__), 'C:/xampp/htdocs'] as $proibido) {
        if (str_starts_with($chave, strtolower(str_replace('\\', '/', $proibido) . '/'))) {
            throw new RuntimeException('Escolha uma pasta privada fora do site e do projeto.');
        }
    }
    return $real . DIRECTORY_SEPARATOR;
}

function finalizar(string $parcial, string $arquivo, string $hash): void
{
    if (!is_file($parcial) || !filesize($parcial) || hash_file('sha256', $parcial) !== $hash) {
        throw new RuntimeException('Falha ao verificar a cópia.');
    }
    if (!rename($parcial, $arquivo)) throw new RuntimeException('Falha ao concluir o arquivo SQL.');
    $linha = $hash . '  ' . basename($arquivo) . PHP_EOL;
    if (file_put_contents($arquivo . '.sha256', $linha) !== strlen($linha)) {
        throw new RuntimeException('Falha ao gravar o código de verificação.');
    }
}

function exportar(string $local, string $externo): void
{
    $local = destino($local);
    $nome = 'acervo-v4-' . gmdate('Ymd-His') . 'Z-' . bin2hex(random_bytes(4)) . '.sql';
    $arquivo = $local . $nome;
    $parcial = $arquivo . '.parcial';
    $bin = getenv('ACERVO_MYSQL_BIN') ?: 'C:/xampp/mysql/bin';
    $ambiente = getenv();
    $ambiente['MYSQL_PWD'] = (string)getenv('ACERVO_SENHA');
    $comando = [$bin . '/mysqldump.exe', '--no-defaults', '--host=127.0.0.1',
        '--port=' . (getenv('ACERVO_PORTA') ?: 3306), '--user=' . (getenv('ACERVO_USUARIO') ?: 'root'),
        '--single-transaction', '--quick', '--skip-lock-tables', '--skip-extended-insert',
        '--hex-blob', '--default-character-set=utf8mb4', '--max-allowed-packet=64M', nomeBanco()];
    try {
        $processo = proc_open($comando, [0 => STDIN, 1 => ['file', $parcial, 'xb'], 2 => STDERR],
            $pipes, null, $ambiente, ['bypass_shell' => true]);
        if (!$processo || proc_close($processo) !== 0) {
            throw new RuntimeException('Falha na exportação do MariaDB.');
        }
        $hash = hash_file('sha256', $parcial);
        finalizar($parcial, $arquivo, $hash);
        echo "Backup local concluído em $arquivo\n";
        $externo = destino($externo);
        if (strcasecmp($local, $externo) === 0 ||
            (getenv('ACERVO_TESTE') !== '1' && strncasecmp($local, $externo, 2) === 0)) {
            throw new RuntimeException('Escolha a unidade do HD externo para a segunda cópia.');
        }
        $parcial = $externo . $nome . '.parcial';
        if (!copy($arquivo, $parcial)) throw new RuntimeException('Falha na cópia externa.');
        finalizar($parcial, $externo . $nome, $hash);
        echo "Cópia externa verificada.\n";
    } finally {
        if (is_file($parcial)) unlink($parcial);
    }
}

try {
    if ($argc !== 3) throw new RuntimeException('Informe a pasta local e a pasta externa.');
    exportar($argv[1], $argv[2]);
} catch (Throwable $erro) {
    fwrite(STDERR, $erro->getMessage() . PHP_EOL);
    exit(1);
}
