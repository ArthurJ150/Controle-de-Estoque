<?php
declare(strict_types=1);

function urlFoto(string $codigo): string
{
    return 'api.php?foto=' . $codigo;
}

// Uma edição pode manter apenas a referência da própria foto, substituir o JPEG ou removê-lo.
function salvarFoto(mysqli $conn, int $id, string $campo, mixed $valor): void
{
    exigir(is_string($valor), 'A imagem enviada é inválida.');
    $anterior = linha($conn, 'SELECT codigo FROM foto WHERE id_objeto=? AND campo=? AND parte=0', [$id, $campo]);
    if ($anterior && $valor === urlFoto($anterior['codigo'])) return;
    if ($anterior) $conn->execute_query('DELETE FROM foto WHERE id_objeto=? AND campo=?', [$id, $campo]);
    if ($valor === '') return;

    $prefixo = 'data:image/jpeg;base64,';
    exigir(str_starts_with($valor, $prefixo) && strlen($valor) <= 2 * 1024 * 1024,
        'Selecione uma foto JPEG dentro do limite de tamanho.');
    $bytes = base64_decode(substr($valor, strlen($prefixo)), true);
    $info = $bytes === false ? false : @getimagesizefromstring($bytes);
    exigir($info && $info[2] === IMAGETYPE_JPEG && max($info[0], $info[1]) <= 1600 && str_ends_with($bytes, "\xff\xd9"),
        'A imagem deve ser um JPEG válido com até 1600 pixels por lado.');
    $codigo = bin2hex(random_bytes(16));
    foreach (str_split($bytes, 512 * 1024) as $parte => $dados) {
        $conn->execute_query('INSERT INTO foto (id_objeto, campo, codigo, parte, dados) VALUES (?, ?, ?, ?, ?)',
            [$id, $campo, $codigo, $parte, $dados]);
    }
}

function fotosCategoria(mysqli $conn, int $categoria): array
{
    $lista = $conn->execute_query('SELECT f.id_objeto, f.campo, f.codigo FROM foto f
        JOIN objeto o ON o.id_objeto=f.id_objeto WHERE o.id_categoria=? AND f.parte=0', [$categoria]);
    $fotos = [];
    foreach ($lista as $foto) $fotos[$foto['id_objeto']][$foto['campo']] = urlFoto($foto['codigo']);
    return $fotos;
}

function exibirFoto(mysqli $conn, mixed $codigo): never
{
    exigir(is_string($codigo) && preg_match('/^[a-f0-9]{32}$/D', $codigo), 'Foto não encontrada.', 404);
    $partes = $conn->execute_query('SELECT dados FROM foto WHERE codigo=? ORDER BY parte', [$codigo]);
    exigir($partes->num_rows > 0, 'Foto não encontrada.', 404);
    header('Content-Type: image/jpeg');
    header('Content-Disposition: inline; filename="acervo.jpg"');
    $bytes = implode('', array_column($partes->fetch_all(MYSQLI_ASSOC), 'dados'));
    header('Content-Length: ' . strlen($bytes));
    echo $bytes;
    exit;
}
