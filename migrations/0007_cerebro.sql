-- Cérebro: notas do cofre Obsidian do Comandante (lidas pelo app do PC) e a fila do que o Manuel escreve de volta.
CREATE TABLE IF NOT EXISTS cerebro_notas (
  caminho      TEXT PRIMARY KEY,
  titulo       TEXT NOT NULL,
  conteudo     TEXT NOT NULL,
  busca        TEXT NOT NULL,      -- título + conteúdo em minúsculas e sem acentos (para a busca)
  tags         TEXT,
  mtime        INTEGER,
  recebido_em  INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cerebro_saida (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  caminho      TEXT NOT NULL,
  conteudo     TEXT NOT NULL,
  modo         TEXT NOT NULL DEFAULT 'anexar' CHECK (modo IN ('anexar', 'criar')),
  criado_em    INTEGER NOT NULL,
  entregue_em  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_cerebro_saida_pendente ON cerebro_saida (entregue_em);
