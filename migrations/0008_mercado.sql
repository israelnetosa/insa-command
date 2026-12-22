-- Dados de mercado reais por ativo (proventos de 12 meses, regularidade, datas-com, range de 52 semanas).
-- Atualizados todo dia pelo app; substituem as estimativas importadas em outubro.
ALTER TABLE assets ADD COLUMN div_12m REAL;
ALTER TABLE assets ADD COLUMN pagamentos_12m INTEGER;
ALTER TABLE assets ADD COLUMN meses_pagos TEXT;          -- JSON: meses (1–12) com data-com nos últimos 12 meses
ALTER TABLE assets ADD COLUMN ultima_data_com TEXT;      -- AAAA-MM-DD
ALTER TABLE assets ADD COLUMN ultimo_provento REAL;      -- R$ por cota da última data-com
ALTER TABLE assets ADD COLUMN proventos_json TEXT;       -- JSON: [{data, valor}] dos últimos 12 meses
ALTER TABLE assets ADD COLUMN dados_fonte TEXT;
ALTER TABLE assets ADD COLUMN dados_em INTEGER;          -- epoch ms
