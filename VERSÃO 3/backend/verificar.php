<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit;
if (PHP_VERSION_ID < 80200 || !extension_loaded('mysqli') || !extension_loaded('mbstring')) {
    fwrite(STDERR, "Use PHP 8.2 ou superior com mysqli e mbstring.\n");
    exit(1);
}
require_once __DIR__ . '/conexao.php';
$porta = @stream_socket_server('tcp://127.0.0.1:8073');
if (!$porta) {
    fwrite(STDERR, "A porta 8073 esta ocupada. Confira se o acervo ja esta aberto.\n");
    exit(1);
}
fclose($porta);
try {
    conectar()->close();
    echo "Banco local pronto.\n";
} catch (Throwable $erro) {
    fwrite(STDERR, "Nao foi possivel abrir o banco do acervo (codigo " . $erro->getCode() . ").\n");
    fwrite(STDERR, "Inicie o MySQL no painel do XAMPP e tente novamente. Confira as configuracoes no README.md.\n");
    exit(1);
}
