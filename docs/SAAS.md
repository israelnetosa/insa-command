# Caminho para SaaS (multi-cliente)

Hoje o INSA Command é **de um dono só**: um banco D1, uma passkey "dona", segredos da conta Cloudflare. A base está pronta para crescer porque o motor é puro e os números saem sempre do razão. Abaixo, o que muda e em que ordem, sem quebrar o uso atual.

## O que já serve como está

- **Motor de cálculo** (`engine.ts`, `matriz.ts`, `relatorio.ts`, `local.ts`): não sabe de usuário nem de banco; recebe lançamentos e cotações e devolve o estado. Reaproveita 100%.
- **Cotações** (`quotes`): são públicas e iguais para todos; viram um cache compartilhado.
- **Front**: telas e componentes não dependem de quem é o dono.
- **Regras de segurança**: prévia + confirmação, anular em vez de apagar, nunca enviar ordens.

## O que precisa mudar

| # | Mudança | Por quê |
|---|---|---|
| 1 | **Coluna `conta_id`** em `movements`, `assets`, `settings`, `conversa`, `propostas`, `ia_uso`, `audit`, `credentials`, `sessions` | Separar os dados de cada cliente. Toda consulta passa a filtrar por conta |
| 2 | **Sessão carrega a conta** (`auth.ts`) e um helper `db(conta)` obrigatório em todas as rotas | Impedir que uma consulta esqueça o filtro |
| 3 | **Cadastro aberto** (passkey + e-mail) no lugar do `SETUP_TOKEN` | Hoje só o dono cria a primeira passkey |
| 4 | **Chaves de IA da plataforma** com cota por conta (`ia_uso` por `conta_id`) | O custo de IA passa a ser do serviço, não do cliente |
| 5 | **Open Finance por conta** (`item` do Pluggy em `settings` da conta, segredos da plataforma) | Cada cliente conecta o próprio banco |
| 6 | **Matriz e missão por conta** (já estão em `settings`) | Cada cliente tem metas e blocos próprios |
| 7 | **Cobrança** (Stripe ou Mercado Pago) com planos por recurso: IA, Open Finance, QG | Monetização |
| 8 | **Termos, LGPD e aviso de não recomendação** em todas as telas de análise | Obrigatório para atender terceiros |
| 9 | **Exportar e excluir conta** (já existe `/api/export`) | Direito do titular (LGPD) |

## Ordem sugerida

1. Itens 1 e 2 com migração que preenche `conta_id = 'dono'` nos dados atuais. O app continua igual para você.
2. Testes de isolamento: um teste que cria duas contas e prova que uma não lê a outra.
3. Itens 3 a 6.
4. Itens 7 a 9 antes de abrir para o primeiro cliente pagante.

## Cuidados regulatórios

O app **organiza e calcula**; não recomenda compra nem venda e não executa ordens. Para vender como serviço no Brasil, manter isso explícito e avaliar com um advogado se algum recurso (ex.: "ordem de aporte") exige registro na CVM como consultoria (Resolução CVM 19/2021).
