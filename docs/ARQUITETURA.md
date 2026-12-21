# Arquitetura

## Visão geral

```
            ┌──────────── navegador / PWA / APK (Capacitor) / Electron ────────────┐
            │  web/*.js  →  esbuild  →  public/app.js  (uma única página, sem framework) │
            └───────────────────────────────┬──────────────────────────────────────┘
                                            │ fetch /api/*  (cookie de sessão ou Bearer)
            ┌───────────────────────────────▼──────────────────────────────────────┐
            │  Cloudflare Worker  src/index.ts  (rotas, segurança, cron a cada 5 min) │
            │   motor puro: engine.ts · matriz.ts · relatorio.ts · local.ts          │
            │   integrações: market.ts (B3) · manuel.ts (IA) · fala.ts · banco.ts    │
            └───────────────────────────────┬──────────────────────────────────────┘
                                            │
                                     D1 (SQLite)  migrations/
```

O app de Windows (`desktop/`) roda o **mesmo** Worker dentro do Electron, com SQLite local (`desktop/d1.ts` imita a API do D1) e o protocolo interno `insa://`.

## Princípio central: o razão é a verdade

Nada de saldo guardado. **Posições, preço médio, caixa e renda fixa são sempre recalculados** a partir da lista de lançamentos (`movements`), em ordem de data (`replay` em `engine.ts`). Consequências:

- Corrigir é **anular** o lançamento errado e lançar o certo; o histórico nunca é reescrito.
- Qualquer número da tela pode ser reproduzido a partir do razão e das cotações.
- O motor é **puro** (sem banco, sem rede) e por isso é o que mais tem testes.

## Módulos do servidor (`src/`)

| Arquivo | Responsabilidade |
|---|---|
| `engine.ts` | `replay` (razão → lotes, PM pela regra da Receita, caixa, RF) e `buildState` (tudo que as telas mostram) |
| `matriz.ts` | Matriz 5x20: blocos, alvos, tetos, trava de caixa, anti-FOMO, fila de compra, capital de risco, radar de escala |
| `relatorio.ts` | Leitura do dia em 4 seções (núcleo, alertas, ordem, radar) |
| `local.ts` | Respostas sem IA (0 tokens): perguntas comuns e lançamentos por frase, sempre como proposta |
| `manuel.ts` | Prompt do M.A.N.U.E.L. (lentes, regras, mestres, protocolo) e chamadas a Claude/Gemini com orçamento diário |
| `mestres.ts` | Conselho de Mestres (Barsi, Bazin, Buffett, Graham…) usado no prompt e no QG |
| `market.ts` | Cotações brapi → Yahoo, cache em `quotes`, série intradiária para o radar |
| `fala.ts` | Voz (TTS) com cache |
| `banco.ts` | Open Finance via Pluggy, **somente leitura**, e conferência com o razão |
| `auth.ts` | Passkey (WebAuthn), sessões (só o hash fica no banco), pareamento de aparelhos, limite de tentativas |
| `seed.ts` | Importação do arquivo de migração (posições iniciais) |

## Módulos do front (`web/`)

| Arquivo | Responsabilidade |
|---|---|
| `app.js` | Rotas (`#/cockpit`, `#/qg`, `#/posicoes`…), telas, conversa do Manuel, atualização silenciosa |
| `qg.js` | Lógica dos 8 agentes do QG (status, linha e raciocínio a partir do estado) |
| `escritorio.js` | Escritório em pixel art (canvas), turnos de trabalho, telão |
| `rosto.js` / `rosto3d.js` | Rosto do Manuel (2D e malha 3D com three.js), legenda sincronizada |
| `voz.js` / `escuta.js` | Microfone, "Hey Manuel" (Vosk no aparelho), interpretação de comandos |
| `ophanim.js` / `toro.js` | Reator do cockpit (anéis e toro de fios) |

## Banco (D1)

| Tabela | Conteúdo |
|---|---|
| `movements` | O razão: compra, venda, provento, aporte, retirada, taxa, ajuste de caixa, eventos, RF |
| `assets` | Cadastro dos ativos (setor, DY de referência, teto Bazin) |
| `quotes` | Última cotação e série do dia por ticker |
| `settings` | Configurações (missão, matriz, aporte mensal, item do Pluggy, preferências do Manuel) |
| `audit` | Trilha de tudo que muda dados |
| `conversa`, `propostas`, `ia_uso` | Conversa do Manuel, propostas aguardando confirmação, gasto de IA |
| `credentials`, `sessions`, `challenges`, `pareamentos` | Passkeys, sessões, desafios WebAuthn, códigos de pareamento |

Migrações são numeradas em `migrations/` e aplicadas pelo CI antes de cada publicação.

## Padrões do código

- **Português** em nomes de domínio, telas e mensagens; termos técnicos padrão (`fetch`, `route`) em inglês.
- **Valores monetários** arredondados com `r2` só na saída; cálculos internos em número cheio.
- **Percentuais**: `peso` é dentro da renda variável; `peso_patrimonio` é sobre o patrimônio total (base da Matriz e da tela de Pelotões).
- **Nada de framework no front:** HTML por template string com `esc()` em todo texto vindo de dados.
- **Qualidade obrigatória:** `npm run check` (tsc com `noUnusedLocals`, eslint sem variáveis indefinidas ou mortas, testes). O CI bloqueia publicação se falhar.
- **Testes** em `test/*.test.ts` com `node:test`: motor, matriz, relatório, respostas locais, voz, banco e precisão dos totais.

## Cérebro (Obsidian)
- `desktop/cerebro.ts`: o app do PC lê e escreve no cofre (só `.md`, só dentro da pasta escolhida).
- `web/cerebro.js`: sincroniza (fila de escrita → cofre; notas alteradas → `/api/cerebro/notas`).
- `src/cerebro.ts`: índice (`cerebro_notas`, coluna `busca` sem acentos), busca e ranqueamento, diário (`cerebro_saida`).
- O Manuel recebe as 3 notas mais relevantes no bloco `<cerebro>` do sistema e cita `[[título]]`.
