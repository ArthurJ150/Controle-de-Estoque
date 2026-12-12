-- Migração para MariaDB do XAMPP. Executada também nas instalações novas.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS somente_leitura BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE categoria ADD COLUMN IF NOT EXISTS revisao INT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE objeto ADD COLUMN IF NOT EXISTS revisao INT UNSIGNED NOT NULL DEFAULT 1;

-- Mantém a identificação da operação mesmo após a exclusão da conta ou do item.
CREATE TABLE IF NOT EXISTS historico (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    instante DATETIME(6) NOT NULL,
    autor_id INT UNSIGNED NOT NULL,
    autor VARCHAR(100) NOT NULL,
    operacao VARCHAR(32) NOT NULL,
    tipo VARCHAR(20) NOT NULL,
    alvo INT UNSIGNED NOT NULL,
    classe VARCHAR(60) NOT NULL,
    titulo VARCHAR(150) NOT NULL,
    INDEX (tipo, alvo, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sincronizacao (
    id TINYINT PRIMARY KEY,
    revisao BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB;
INSERT IGNORE INTO sincronizacao (id, revisao) VALUES (1, 0);
