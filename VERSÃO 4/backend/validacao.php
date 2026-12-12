<?php
declare(strict_types=1);

class ErroAcervo extends RuntimeException {}

function exigir(bool $valido, string $mensagem, int $status = 422): void
{
    if (!$valido) throw new ErroAcervo($mensagem, $status);
}

function identificador(mixed $valor): int
{
    exigir(is_int($valor) || is_string($valor), 'Identificador ausente ou inválido.');
    exigir((bool)preg_match('/^[1-9][0-9]{0,9}$/D', (string)$valor) && (int)$valor <= 4294967295, 'Identificador inválido.');
    return (int)$valor;
}

function texto(mixed $valor, string $rotulo, int $limite, bool $obrigatorio = false): string
{
    exigir(is_string($valor) || is_int($valor) || is_float($valor), "O campo \"$rotulo\" é inválido.");
    $valor = trim((string)$valor);
    exigir(!$obrigatorio || $valor !== '', "Preencha o campo \"$rotulo\".");
    exigir(mb_strlen($valor, 'UTF-8') <= $limite, "O campo \"$rotulo\" excede o limite de $limite caracteres.");
    return $valor;
}

function normalizar(string $valor): string
{
    $semAcentos = strtr(mb_strtolower($valor, 'UTF-8'), [
        'á'=>'a','à'=>'a','ã'=>'a','â'=>'a','ä'=>'a','ç'=>'c','é'=>'e','ê'=>'e','è'=>'e','ë'=>'e',
        'í'=>'i','ì'=>'i','î'=>'i','ï'=>'i','ó'=>'o','ô'=>'o','õ'=>'o','ò'=>'o','ö'=>'o',
        'ú'=>'u','ù'=>'u','û'=>'u','ü'=>'u','ñ'=>'n'
    ]);
    return preg_replace('/[^a-z0-9]/', '', $semAcentos);
}

function jsonBanco(array $dados): string
{
    return json_encode($dados, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
