-- Esquema exclusivo da versão 3. A conexão seleciona o banco antes de executar este arquivo.
CREATE TABLE IF NOT EXISTS categoria (
    id_categoria INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    categoria VARCHAR(60) NOT NULL,
    chave VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    campos JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS usuarios (
    id_Usuario INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL UNIQUE,
    categoria VARCHAR(100) NOT NULL,
    senha VARCHAR(255) NOT NULL,
    administrador BOOLEAN NOT NULL DEFAULT FALSE,
    versao INT UNSIGNED NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS objeto (
    id_objeto INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    quantidade INT UNSIGNED NOT NULL DEFAULT 1,
    situacao ENUM('disponivel','emprestado','vendido') NOT NULL DEFAULT 'disponivel',
    id_categoria INT UNSIGNED NOT NULL,
    valores JSON NOT NULL,
    FOREIGN KEY (id_categoria) REFERENCES categoria(id_categoria) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS roupa (
    id_objeto INT UNSIGNED PRIMARY KEY,
    tamanho VARCHAR(30) NOT NULL,
    descricao VARCHAR(1000) NOT NULL,
    cor VARCHAR(50) NOT NULL,
    responsavel VARCHAR(100) NOT NULL,
    cpf VARCHAR(14) NOT NULL,
    telefone VARCHAR(15) NOT NULL,
    email VARCHAR(254) NOT NULL,
    endereco VARCHAR(250) NOT NULL,
    tipoPosse VARCHAR(40) NOT NULL,
    duracaoPosse VARCHAR(100) NOT NULL,
    FOREIGN KEY (id_objeto) REFERENCES objeto(id_objeto) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Partes de até 512 KiB para funcionar também com max_allowed_packet de 1 MiB do XAMPP.
CREATE TABLE IF NOT EXISTS foto (
    id_objeto INT UNSIGNED NOT NULL,
    campo VARCHAR(32) NOT NULL,
    codigo CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    parte TINYINT UNSIGNED NOT NULL,
    dados MEDIUMBLOB NOT NULL,
    PRIMARY KEY (id_objeto, campo, parte),
    UNIQUE KEY (codigo, parte),
    FOREIGN KEY (id_objeto) REFERENCES objeto(id_objeto) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO categoria (id_categoria, categoria, chave, campos)
VALUES (1, 'Roupas', 'roupas', '[]')
ON DUPLICATE KEY UPDATE id_categoria = id_categoria;
