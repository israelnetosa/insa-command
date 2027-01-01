# Histórico de versões

Registro do que entrou em cada versão do INSA Command, da mais nova para a mais antiga.

## 2.47.0 — QG em 3D de alta qualidade
- Base secreta refeita: salas de vidro com néon, mesas com monitores ao vivo, telão curvo com os dados da carteira, cofre com laser, antena, biblioteca, racks de servidores e plataforma de comando com holograma da matriz.
- Agentes humanoides 3D animados (fato escuro, óculos-visor e auricular na cor de cada agente): trabalham na sala, andam até à mesa de comando no turno, entregam o relatório e voltam. M.A.N.U.E.L. como chefe; dois seguranças em ronda.
- Iluminação com sombras suaves, reflexos e bloom; câmera enquadrada; no telemóvel a base é vista de lado para caber inteira; modo leve em aparelhos fracos.

## 2.46.1 · 01/01/2027
- QG 3D: enquadramento inicial mais próximo, o andar preenche o palco.

## 2.46.0 · 01/01/2027
- **QG em 3D**: o quartel-general vira um andar isométrico com setores envidraçados, cada agente na sua sala com a luz da sua cor e o M.A.N.U.E.L. no palco central. Girar, aproximar e centralizar; toque num agente para ver o relatório.
- Em cada turno, cada setor trabalha e envia o relatório ao palco (pulso de luz). A **esteira do turno** no topo mostra cada etapa: aguardando, trabalhando, entregue, até o veredito.
- Caixa de comando "M.A.N.U.E.L., às suas ordens" no QG. Aparelho sem WebGL continua com o escritório em pixel art.

## 2.46.0 · 26/12/2026
- **Escrivão pelo extrato**: cada movimento do banco é lido e lançado como o que é: depósito, rendimento (com o ativo), compra, venda, aplicação, resgate, taxa ou retirada. Nada mais é deduzido da diferença de saldo e nenhum dinheiro vira aporte por omissão.
- Rendimentos vêm com o ativo informado pelo próprio banco. Créditos de centavos e vários rendimentos no mesmo crédito também são separados.
- Compras entram com o dinheiro que realmente saiu da conta: ordem menos o troco, com as taxas.
- O que não é identificado aparece no Cockpit com a pergunta "O que foi?" e a lista de respostas. O que o banco ainda não completou aparece em "Aguardando o banco completar".
- Um movimento nunca entra duas vezes, mesmo se já foi lançado à mão ou se a conexão com o banco for refeita.

## 2.45.5 · 26/12/2026
- Cockpit: um lançamento automático que foi corrigido ou anulado no Livro-razão sai do "Lançado sozinho".
- Desfazer um aporte ou provento automático impede só que aquele valor volte a entrar sozinho, não os seguintes.

## 2.45.4 · 26/12/2026
- Escrivão: rendimento de ativo sem data de pagamento na fonte (quase todos, menos os da brapi) deixa de virar aporte. O dinheiro que entra é comparado com as cotas na data-com × o provento de cada ativo; se bater, entra como provento. Se servir para mais de um ativo, espera o Comandante.

## 2.45.3 · 25/12/2026
- Proventos: o pagamento passa a ser identificado no próprio dia em que cai (antes, só depois de 5 dias).
- Escrivão: o rendimento da renda fixa vai num lote próprio e entra sozinho mesmo quando há outra coisa esperando confirmação (ex.: uma retirada).

## 2.45.2 · 24/12/2026
- Escrivão: dinheiro que sai da carteira (ex.: reserva usada para pagar o cartão) vira proposta de **retirada** pronta para confirmar, em vez de uma divergência sem correção. Nunca é lançada sozinha.

## 2.45.1 · 22/12/2026
- "Anote / lembre / guarde / registre na memória …": o Manuel guarda o fato na nota fixa "Memória do Comandante" e confirma em uma frase, sem IA e sem relatório. Os fatos guardados vão sempre para o Manuel em toda conversa.
- O Manuel responde ao que foi perguntado: o relatório de 4 seções fica só para a leitura do dia, o aporte do mês e a avaliação de um ativo.

## 2.45.0 · 22/12/2026
- **Memória do Manuel na nuvem**: conversas, decisões e lançamentos viram o diário do dia direto na nuvem e o Manuel consulta esse diário em toda pergunta. Funciona no celular, sem PC e sem Obsidian, para o dono e para os clientes.
- **Obsidian vira opcional**: com o cofre ligado no app do PC, o Manuel também lê as notas do cofre e o diário é entregue lá. Na primeira sincronização, toda a memória já escrita vai para o cofre; a memória do Manuel nunca é apagada por ainda não estar no cofre.
- Ajustes mostra "Memória na nuvem" e o estado do Obsidian separadamente.

## 2.44.3 · 22/12/2026
- Fases e regras · Projeção dos marcos refeita pela estratégia de aporte crescente (com a estratégia, conservador, otimista e aporte parado), sem o "aporte de R$ 500" antigo e com os cabeçalhos legíveis.
- A ordem do mês no Cockpit passa a usar o aporte-alvo do ano (o aporte mínimo dos Ajustes vira só o piso). O prazo do próximo marco no Cockpit e os cenários da Estratégia seguem a mesma conta.

## 2.44.2 · 22/12/2026
- Acesso simples: Face ID / digital (passkey) é o caminho principal. Fica guardado no iCloud (iPhone, iPad, Mac) ou na conta Google (Android), sem senha e sem configuração extra. O Google continua como opção quando a nuvem tiver o ID configurado.
- Removidos "Entrar com a Apple" e o e-mail com código (exigiam conta paga de desenvolvedor e domínio próprio).

## 2.44.1 · 22/12/2026
- Primeiro acesso: o passo "Crie o seu acesso" ficou objetivo. "Continuar com a Apple" e "Continuar com o Google" em destaque, um embaixo do outro; e-mail e Face ID/digital em "Outras formas". As contas vinculadas aparecem numa faixa verde.

## 2.44.0 · 22/12/2026
- **Primeiro acesso refeito**, passo a passo e com exemplos: o que vamos fazer, criar o acesso (obrigatório pelo menos um), termos, ritmo com o exemplo da bola de neve calculado com os números do cliente, carteira, aparelhos, mapa e o checklist do primeiro mês.
- **Começo do zero**: o Manuel e o QG montam o núcleo inicial a partir do Universo INSA com os dados do dia (renda, preço contra o teto, regularidade), um ou dois ativos por bloco conforme o aporte, com troca livre; mostram o primeiro aporte (reserva + compra) e o "caminho das pedras" (corretora, Pix, reserva, home broker com ordem limitada e fracionário). O Manuel abre com a primeira missão em vez de "patrimônio de R$ 0".
- **Já invisto**: além da tabela, colar vários ativos de uma vez ("ITUB4 100 31,50") e onde achar a quantidade e o preço médio na corretora.
- **Novas formas de entrar**: Entrar com a Apple e e-mail com código de 6 dígitos (validação do usuário), além de Google e Face ID/digital, no login, no onboarding e em Ajustes. Cada uma só aparece quando a nuvem tem a configuração (APPLE_CLIENT_ID, RESEND_API_KEY/EMAIL_DE, GOOGLE_CLIENT_ID).
- O cliente começa com a estratégia de aporte crescente ancorada no aporte informado. "Registrar" volta ao menu quando não há banco conectado. Mensagem de convite com as instruções completas.

## 2.43.0 · 22/12/2026
- **Escrivão automático**: duas leituras do Nubank por dia; o inequívoco entra no razão sozinho (aporte, compra que fecha com o caixa, venda com a negociação informada pelo banco, provento da B3, rendimento, aplicação e resgate de renda fixa). Preço real quando o banco informa a negociação; senão, cotação do dia ajustada pelo caixa (marcado como estimado).
- Ficam esperando o Comandante: ativo fora da carteira e da matriz, desdobramento/bonificação recente (eventos lidos do Yahoo), venda sem dados do banco, saída de caixa sem explicação e o freio de segurança (lançamento acima de R$ 5 mil ou mais de 5 no dia).
- Cockpit mostra "Lançado sozinho" com **Desfazer** por 30 dias (o que foi desfeito não volta a entrar sozinho) e "Espera você" com o motivo e a correção pronta. Livro-razão identifica a origem de cada lançamento.
- "Registrar" sai do menu: o lançamento manual fica no Livro-razão, só para o que o banco não vê. Removido o código antigo da auditoria.

## 2.42.0 · 22/12/2026
- Estratégia de **aporte crescente**: o aporte-alvo sobe todo janeiro em 10% acima da inflação (IPCA 12 meses do Banco Central, com reserva na brapi). Âncora gravada na estratégia; sem âncora, parte do ritmo real.
- Bola de neve, metas de renda e roteiro dos 12 meses passam a seguir o aporte-alvo. A Bola de neve destaca o prazo até a meta, quanto a estratégia adianta e o valor da meta em dinheiro de hoje.
- Do dia 25 em diante, aporte do mês abaixo do alvo vira alerta. O Manuel conhece o alvo do ano e cobra.

## 2.41.0 · 22/12/2026
- Estratégia ganha o card **Bola de neve**: ano a ano, o que você aporta (fixo) contra o que a carteira gera sozinha (crescente), com a virada marcada, os marcos de renda e quanto do patrimônio veio da bola de neve. Mesmo cenário base das metas, recalculado a cada abertura.
- Manuel recebe a curva no dossiê e explica prazos mostrando a aceleração, não só o número final.
- Testes usam só números genéricos (nenhum valor real de carteira no repositório).

## 2.40.0 — Escrivão: conferência diária com o Nubank (o banco prevalece)
- Todo dia o Escrivão compara posições, renda fixa, caixa e proventos do razão com o Open Finance e lista as pendências, cada uma com a correção pronta (o banco prevalece).
- Proventos: cruza o que a empresa pagou (data de pagamento da B3) com os créditos da conta no Nubank; usa o valor do banco quando o crédito aparece.
- Cockpit: "Carteira em dia" ou as pendências com o botão Lançar (o toque é a confirmação do Comandante) e "conferir agora". QG: o Escrivão mostra o estado; o Manuel recebe a conferência no dossiê.

## 2.39.0 — Controles do fechamento de dezembro
- Conferência com o banco compara o total da renda fixa (app × CDBs/títulos) e conta diferença acima de R$ 1 como divergência.
- Ajuste de caixa positivo acima de R$ 20 pergunta se foi aporte e oferece lançar como aporte (ajuste não entra no ritmo real); o Manuel propõe depósito sempre como aporte.
- Aviso de provento pago pela empresa (data de pagamento da B3) e ainda não registrado no razão.
- Base de proventos: quem paga um mensal pequeno e um grande anual (ITUB4) usa a média de 24 meses; brapi guarda a data de pagamento.

## 2.38.0 — Dados de mercado reais e Mesa de Oportunidades
- Todo dia, depois do pregão: proventos reais de 12 meses por cota (Yahoo, eventos de dividendos), regularidade, meses pagos, última data-com, máxima e mínima de 52 semanas. Substituem as estimativas de outubro: renda estimada, DY, teto Bazin (6%), zona ataque/espera, Magic Number e roteiro passam a usar dados reais.
- Mesa de Oportunidades no QG: as 5 lentes (Buffett/Barsi 30, Salomão 20, Dalio 20, J.P. Morgan 20, Simons 10) sobre cada ativo, nota 0–100, motivos, próxima data-com estimada; elegíveis primeiro, os de fora com o motivo (bloco congelado, fora do núcleo, capital de risco). Marca o ativo da ordem do mês.
- O Manuel recebe a Mesa no dossiê. POST /api/mercado/atualizar força a coleta.

## 2.37.3
- Estratégia: o card de candidatos só aparece se houver pesquisa em vigor (a de 16/10/2026 foi descartada pelo dono).
- Lente Salomão alinhada à matriz (8 pilares de renda: 2 por bloco × 4 blocos, mais o caixa).

## 2.37.2 — Uma fonte de verdade: a matriz
- Plano: a tabela "alvo vs. campo" mostra os 5 blocos da matriz (alvo, teto, atual, situação), não mais os pesos por ativo da Fase 1 de outubro.
- Fases derivadas da matriz: Núcleo (até o limite de pulverização) e Expansão.
- Estratégia: metas de renda e cenários calculados no ritmo real (antes: tabela fixa de R$ 500/mês); candidatos marcados como estudo.
- POST /api/estrategia: o dono atualiza o plano escrito (estratégia, regras, lentes) com auditoria.

## 2.37.1 — Roteiro dos 12 meses calculado
- O roteiro deixa de ser a tabela fixa importada em 09/10/2026 (preços antigos, matriz antiga, R$ 500/mês, com WEGE3/NDIV11 congelados e sem MXRF11).
- Agora é o próprio motor de ordem aplicado mês a mês: ritmo real de aporte, matriz atual com todas as travas, preços de hoje, sobra para RF e proventos reinvestidos. Recalcula a cada abertura.
- O Manuel usa o mesmo roteiro calculado; clientes sem plano importado também veem o roteiro.

## 2.37.0 — Formas de entrar e Android
- Passkey (Face ID, digital, Windows Hello): criada no primeiro acesso ou em Ajustes → Formas de entrar; a tela de login oferece "Entrar com Face ID / digital".
- "Continuar com Google": verificação do token no servidor (assinatura, emissor, audiência, validade, e-mail verificado); vincula a conta ao Comandante e permite entrar em aparelhos novos. Ativa quando a nuvem tem GOOGLE_CLIENT_ID.
- Primeiro acesso ganhou o passo "A sua chave de entrada" (8 passos).
- Android: instruções no primeiro acesso, faixa "Instale o app" na entrada com o botão de instalação do Chrome, e a mensagem do convite inclui o Android.

## 2.36.0 — Primeiro cliente: nuvem própria, convite e onboarding com o Manuel
- Nuvem por cliente (workflow "Nuvens de clientes" + clientes.json): servidor e banco D1 só dele, edição "cliente", atualizada junto com cada versão.
- Convite: código derivado do código do dono (sem segredo novo, nada em log); o dono vê endereço, convite e a mensagem pronta em Ajustes → Clientes.
- Entrada do cliente: código de convite + "Como o Manuel deve chamá-lo?"; no iPhone, o app pede para ser instalado na tela de início antes (sessão própria do app instalado).
- Primeiro acesso em 7 passos conduzidos pelo Manuel, com voz: boas-vindas pelo nome, termos (não é recomendação regulada, nunca envia ordens), ritmo (aporte mínimo, meta, caixa), carteira (bloco sugerido por ativo), aparelhos (iPhone, PC, código de 8 dígitos), mapa do comando, conclusão com a primeira leitura.
- Edição cliente: Método INSA com matriz limpa (5 blocos, mesmas travas, sem os ativos, teses e decisões do dono) e o Manuel tratando o cliente pelo nome, com a matriz dele.
- PC de cliente: instalação nova entra direto com "Tenho um convite / Conectar à minha nuvem", sem PIN nem banco local.

## 2.35.0 — Cérebro: o cofre Obsidian
- O app do PC lê o cofre Obsidian (só arquivos .md, ignora .obsidian e pastas ocultas, até 4.000 notas) e envia um índice para a nuvem do dono.
- A cada pergunta à IA, o Manuel busca as notas relevantes (tickers, termos, título com peso, diário recente) e cita a nota como [[título]]; a resposta mostra "Do cérebro".
- Diário do Manuel em "INSA Command/Diário/AAAA-MM-DD.md": conversas e lançamentos no razão. O diário volta ao índice: é a memória de longo prazo.
- A escrita espera o PC numa fila (celular conversa normalmente); nada sobrescreve nota do Comandante; nada é gravado fora do cofre.
- Ajustes → Cérebro · Obsidian: escolher a pasta do cofre, sincronizar agora, status. Sincronização automática ao abrir, a cada 5 min e ao voltar ao app.
- Rótulos da voz: "Natural do Manuel, mentor".

## 2.34.0 — A voz do Manuel, mentor
- Direção de voz nova: barítono maduro, mentor que já viveu muitos ciclos, português do Brasil (sotaque paulistano neutro), pausa antes da conclusão, ênfase no número que importa.
- Emoção pelo conteúdo: alerta (firme, protetor), conquista (orgulho contido), ensino (paciente) e briefing (seguro). Uma emoção só por fala, todas as partes soam como a mesma pessoa.
- Pronúncia: códigos da B3 soletrados à brasileira (BTLG11 → "bê tê éle gê 11"), datas por extenso, "a.a." → "ao ano".
- Estúdio no aparelho: corte de graves sujos, corpo, menos "caixa", presença, ar, compressão, sala discreta e limitador.
- A voz começa mais rápido (primeira frase curta) e falas repetidas voltam na hora (cache persistente no aparelho).

## 2.33.2 — Selic automática pela brapi (BRAPI_TOKEN ativo); a atualização automática mantém o último Focus registrado

## 2.33 · Núcleo por bloco

- Até R$ 25 mil de patrimônio, **só os 2 ativos de maior renda de cada bloco recebem aporte** (DY corrente; empate pelo maior valor). Os demais ficam como estão, sem aporte e sem venda, até a carteira passar de R$ 25 mil. Migalhas não compõem: cada real vai para onde gera mais renda para reinvestir.
- Os ativos fora do núcleo aparecem nos Pelotões no fim da fila, com o motivo, e não têm alvo individual; o alvo do bloco se divide entre os 2 do núcleo.

## 2.32 · Aporte real, não o mínimo

- O aporte mensal das configurações (R$ 500) passa a ser tratado como **mínimo**. O app calcula a **média real** dos aportes lançados no razão (desde o primeiro mês com aporte) e usa essa média nas projeções e nos prazos dos marcos.
- Novo cenário "só o mínimo" no Plano, para comparar com o ritmo real; "aporte em dobro" passa a dobrar o ritmo real.
- Cockpit, Ordem de execução, leitura do dia e Manuel mostram o ritmo real ao lado do mínimo.

## 2.31 · Juros reais e prazo de cada marco

- **Selic e Boletim Focus do Banco Central** (SGS 432 e Expectativas de Mercado), renovados a cada 12 h pelo cron e guardados em `settings.juros`. Rota `GET/POST /api/juros`.
- A renda fixa rende pelo **CDI real** (≈ Selic − 0,10, menos 15% de IR), não por um número fixo no código.
- Nova seção **Cenário de juros** no Plano: Selic de hoje e a mediana do Focus para o fim de cada ano.
- **Projeção com o DY real da carteira** (antes era fixo em 6–8%) e novo cenário **aporte em dobro**, que mostra o efeito da principal alavanca.
- **Prazo de cada marco**: o Cockpit, a leitura do dia e o Manuel dizem em quantos meses chega o próximo marco no ritmo atual e com o aporte em dobro.

## 2.30 · Mais FIIs, mais renda para reinvestir

- **Matriz revisada (21/12/2026):** FIIs com alvo de **30%** (teto 35%) e Crescimento/ETFs com **10%** (teto 15%). Caixa/RF, Bancos e Energia seguem em 20%.
- **Alvos individuais:** MXRF11 (papel) e BTLG11 (tijolo) passam a **15% cada**.
- **Lista de espera de FIIs:** GGRC11, BTHF11 e XPML11, nesta ordem. Só entram quando o patrimônio passar de R$ 25 mil (regra de não pulverizar); aí o bloco se divide entre eles. A tela da Matriz mostra a lista.
- Crescimento acima do novo teto fica sem aportes até diluir; nada é vendido.
- O sub-alvo tijolo/papel dos FIIs acompanha o alvo do bloco (metade para cada lado), em vez de 10% fixo.
- A Ordem de execução explica quando a compra usa centavos que já estavam no caixa da conta.

## 2.29.1 · Decisão sobre o BITC11

- Tese do Capital de Risco atualizada em 21/12/2026: o dono mantém a posição a −53% (≈2,5% do patrimônio), **sem aportes novos**.
- Orçamento do balde de risco no aporte: 5% → **0%**. Corte obrigatório: −50% → **−80%**. Nova revisão em 90 dias.
- Prompt do M.A.N.U.E.L., Conselho de Mestres e tela de Estratégia mostram a regra nova.

## 2.29 · Revisão geral de qualidade

- **Código morto removido:** o console antigo do Manuel (avatar embutido, holograma, compactação ao rolar), funções sem uso, o protótipo `componentes/OphanimCore.tsx` e cerca de 80 regras de estilo que nenhuma tela usava mais.
- **Rota de diagnóstico `/api/banco/bruto` removida:** os dados crus do banco não ficam mais expostos nem para o dono; a conferência continua em `/api/banco/conferencia`.
- **Precisão:** o peso de cada ativo nos Pelotões passa a ser **do patrimônio** (renda variável + caixa + renda fixa), a mesma base da Matriz 5x20. Antes mostrava o peso só dentro da renda variável, com o rótulo "da carteira".
- **Alertas calibrados:** variação de 3% a 6% no dia é **atenção**; só a partir de 6% vira **crítico**.
- **Fala:** "o detalhe completo está na conversa, em escrever" (o console virou a conversa do terminal).
- **Testes de precisão** para patrimônio, custo × mercado, resultado do dia, pesos e níveis de alerta (50 testes).
- **Padronização:** `npm run check` roda tipos, lint e testes, e é obrigatório em todo deploy e build (GitHub Actions). Histórico movido para este arquivo; arquitetura e caminho para SaaS em `docs/`.

## 2.27 · Telão maior e curvo

- O telão do QG ficou cerca de 30% mais largo e 20% mais alto, com bordas curvas, reflexo nas pontas e sombra nas laterais.
- O texto do telão escala com a cena e quebra linha em vez de cortar.

## 2.28 · Tela estável

- A atualização automática (a cada 2 min) **não redesenha mais a tela se nada mudou**.
- Quando há dados novos, ela **espera você parar de mexer** (45 s sem tocar, rolar ou digitar) e redesenha **sem voltar ao topo**, mantendo abertas as seções que você abriu e sem reiniciar a fita de cotações nem os anéis.
- O **Radar** ao vivo (30 s) também pausa enquanto você rola ou toca e preserva a posição.
- Atualização do app pronta no computador: só um aviso, sem recarregar a tela.

## 2.26 · O Manuel só na aba de cima

- O console saiu do QG. O **QG** voltou a ser só a sala dos agentes: escritório vivo, elenco e relatórios do turno.
- O **M.A.N.U.E.L.** vive na **aba de cima**, em todas as telas, inclusive no QG. Puxe ou toque e ele aparece em tela cheia, reagindo como de costume: rosto, humor, avisos, leitura do dia e "segure para falar".
- Novo botão **⌨ escrever** no terminal: abre a conversa por texto por baixo do rosto, com histórico, atalhos, ＋ Operação e caixa de mensagem. "▾ ver o rosto" recolhe a conversa; as respostas continuam faladas e legendadas pelo rosto.
- "Perguntar ao Manuel" num agente do QG e o botão "Falar com o Manuel" do Cockpit abrem o terminal já com a conversa.
- Barra de baixo: Cockpit · QG · Pelotões · Radar · Mais.

## 2.25 · QG e M.A.N.U.E.L. numa aba só

- A aba **Manuel** saiu da barra: o console foi para dentro do **QG**, onde o Manuel já é o chefe que recebe os relatórios e assina o veredito.
- **QG · M.A.N.U.E.L.:** escritório vivo no topo; **Mesa do M.A.N.U.E.L.**, com o veredito do turno e a leitura do dia; relatórios do turno recolhíveis; e, embaixo, a **conversa** com atalhos, ＋ Operação, voz e caixa presa no rodapé.
- "Perguntar ao Manuel" num agente envia a pergunta direto na conversa da mesma tela. A primeira frase da resposta aparece também no balão do Manuel no escritório.
- Barra de baixo: **Cockpit · QG · Pelotões · Radar · Mais** (o Radar voltou). Links antigos para #/manuel abrem o QG.
- Continuam iguais: o cumprimento do dia em tela cheia, a puxada de cima para falar com o Manuel de qualquer tela (fica oculta dentro do QG) e o "Hey Manuel".

## 2.24 · Acabamento premium

- **Tipografia de app de alto padrão:** texto e números em Inter, com números tabulares que não "dançam". A fonte mono fica só para o HUD: relógio, fita de cotações e etiquetas.
- **Painel-herói no Cockpit:** patrimônio grande (centavos menores), pílula do dia, renda passiva (RV/RF), não realizado, DY consolidado e barra rumo ao próximo marco, tudo num painel só. Os 4 cartões de número saíram.
- **Painéis de vidro:** bordas e colchetes mais sutis, sombra, mais respiro; condições viraram uma lista limpa; proventos vazios mostram uma frase em vez de um gráfico vazio.
- **Pelotões:** cada ativo virou uma linha de carteira premium, com selo colorido por bloco, valor, pílula do dia, resultado, posição na fila, zona e Magic Number.
- **Livro-razão no celular:** linha do tempo agrupada por mês, com ícone por tipo; "anular" virou um link discreto, que ainda pede confirmação.
- **Registrar:** tipos de lançamento em pílulas roláveis.
- **Tabelas:** sem cara de planilha, com cabeçalho discreto e linhas mais leves.
- **Aviso do Manuel:** pílula discreta, mostrada uma vez por sessão, não a cada abertura.

## 2.23 · QG vivo

O QG virou um **escritório em pixel art onde os agentes trabalham**, com personagens próprios do INSA:

- **Turnos de trabalho** (a cada 2 min ou em "Novo turno agora") seguindo a esteira real: Correspondente coleta mercado, razão e banco → Batedor varre → Intendente dimensiona → Inspetor confere → Sentinela checa travas → Escrivão confere o razão → Conselho opina → M.A.N.U.E.L. compila e carimba o veredito.
- Cada agente **digita, mostra o progresso no monitor, fala o resultado e caminha até a mesa do chefe** com o relatório na mão; a pilha de papéis cresce na mesa do M.A.N.U.E.L.
- **Monitores com dados reais**: variação dos ativos (Batedor), blocos da matriz contra o alvo (Intendente), preço contra PM (Inspetor), caixa contra o mínimo (Sentinela), proventos por mês (Correspondente), status dos 7 agentes (chefe) e Ibovespa intradiário nos monitores secundários.
- **Telão** com slides do cockpit e do mercado (carteira hoje, Ibovespa com gráfico, dólar/bitcoin/S&P, variação dos pelotões, renda passiva e marco, ordem do mês e veredito) e fita de cotações correndo.
- **Vida no escritório**: antena girando quando coleta, LEDs do servidor, cofre com alarme quando há trava (pisca rápido no veto), luminária, café fumegando, plantas ao vento.
- **Relatórios do turno** chegam numa lista abaixo, na ordem de entrega; tocar no agente (na cena, no elenco ou no relatório) abre o raciocínio completo.

## 2.22 · QG do Exército

Nova aba **QG** (no lugar do Radar na barra; o Radar segue no "Mais" e no posto do Batedor). Oito agentes, personagens próprios do INSA, cada um no seu posto com luz de status e uma linha ao vivo:

- **Batedor · SCAN** (radar): zona de ataque e maior queda do dia.
- **Intendente · SIZE** (matriz 5x20): o aporte do mês, entre RF e a próxima compra.
- **Inspetor · VET** (viés): preço contra PM e teto Bazin, anti-FOMO.
- **Sentinela · RISK** (veto): trava de caixa, blocos congelados, capital de risco.
- **Escrivão · FILLS** (razão): último lançamento e conexão Open Finance.
- **Correspondente · CRAWLER**: proventos a receber e choques de preço.
- **Conselho · MESTRES**: o mestre que preside a decisão do dia.
- **M.A.N.U.E.L. · CHIEF**: assina o Veredito do Board.

Tocar num posto abre o raciocínio completo, com "Perguntar ao Manuel" (já envia a pergunta certa) e o atalho para a tela daquele agente. Tudo calculado no aparelho, 0 tokens. Nenhum agente envia ordem.

## 2.21 · Menos texto, menos digitação

- **Resposta resumida + "Ver detalhe completo":** respostas longas mostram na tela o mesmo resumo que o Manuel fala; o relatório inteiro fica recolhido logo abaixo.
- **＋ Operação:** no console, Compra/Venda + ativo + cotas + preço (o preço vem preenchido com a cotação). Vira a frase "comprei 10 ITUB4 a 40,81" e segue o fluxo normal de proposta com "Confirmar e gravar".
- **Cockpit em modo leitura (celular):** os 4 números (resultado do dia, não realizado, renda passiva, próximo marco) e a leitura da ponte no topo; anéis, ordem do mês, matriz, condições e proventos ficam em "Painel completo", que lembra se você deixou aberto.

## 2.20 · UX no celular

- **Console do Manuel com uma rolagem só:** a conversa não tem mais caixa rolando dentro da página; a caixa de mensagem fica presa logo acima das abas, cresce com o texto (até 140px) e tem botões de 48px.
- **Fala objetiva que termina:** "ouvir" lê a resposta original (não o texto da tela); relatórios longos viram resumo falado (seções + veredito, "o detalhe completo está no console"); o microfone não reabre entre partes do áudio; botão ■ aparece só enquanto o Manuel fala.
- **Legibilidade:** fonte mínima 11px (antes 59–116 elementos abaixo de 12px por tela), balões 15px, telemetria atenuada atrás do console, alvos de toque ≥44px.
- **Sem sobreposições:** a aba de puxar não cobre títulos, avisos aparecem no topo (longe da caixa de mensagem) e o rosto compacto fica separado da conversa.
- **Relatório mais curto:** radar mostra só os 2 próximos marcos + a meta de R$ 20 mil/mês.

## 2.19 · Conselho de Mestres

- `src/mestres.ts` compila os mestres — Luiz Barsi, Décio Bazin, Warren Buffett, Benjamin Graham, Charlie Munger, Peter Lynch, John Bogle, Morgan Housel, Ray Dalio, Jim Simons, Fora da Curva e Max Gunther (Axiomas de Zurique) — com o que cada um ensina e a regra do app que já aplica o ensinamento.
- Entra sempre no raciocínio do Manuel (junto das 5 lentes, regras de engajamento, matriz e pilares) e aparece em Estratégia → "Conselho de Mestres".

## 2.18 · Conselho ampliado (somar, não substituir)

- As 5 lentes do Conselho e as Regras de engajamento originais voltam a entrar no dossiê do Manuel, ao lado da postura de Estrategista C-Level/Auditor de Risco, da Matriz 5x20 e dos 4 pilares (Housel, Bogle, Fora da Curva, Zurique). Ele cita a lente ou o pilar que sustenta cada ponto; em conflito, explica e segue a regra mais protetora do capital.
- O protocolo de decisão termina com o Veredito do Board (Aprovado / Reprovado / Necessita de Dados Operacionais).
- Estratégia ganha o cartão "Conselho ampliado · 4 pilares" ao lado das 5 lentes, com os dois baldes.

## 2.17 · Capital de Risco com tese e orçamento próprio

- BITC11 segue no Capital de Risco com **tese escrita** (`risco_tese`) e **aportes fixos**: 5% de cada aporte mensal (`risco_aporte_pct`), tirados da parte de renda variável — nunca da trava de caixa —, guardados à parte até completar 1 cota e só enquanto o balde estiver abaixo do teto de 5%.
- Gatilho a −20% vs PM vira **revisão de tese** válida por 90 dias (`risco_revisado_em`, `risco_revisao_dias`); **corte obrigatório a −50%** (`risco_stop_duro`), independentemente da tese. Realização de 1/3 a +50%.

## 2.16 · Os 4 pilares e os dois baldes

- **Manuel como estrategista e mentor** (Housel, Bogle, Fora da Curva, Axiomas de Zurique). Para dúvidas de onde investir, avaliação de ativo ou decisão, responde no protocolo: 1. Enquadramento do Balde · 2. Filtro de Risco e Viés · 3. Fundamentos e Margem de Segurança · 4. Plano de Ação e Critério de Saída. A leitura diária e o aporte seguem o formato da matriz.
- **Dois baldes que não misturam regras:** Base Patrimonial (matriz 5x20, nunca vende no prejuízo) e Capital de Risco (`settings.matriz.capital_risco`, padrão BITC11; teto 5% do patrimônio; gatilho de corte a −20% vs PM; realização de 33% a +50%). A Base não financia o Capital de Risco: ele sai da fila de aportes.
- **Margem de segurança na fila:** em FIIs, bancos e energia, ativo acima do teto Bazin (zona espera) vai para trás.
- Alertas e relatório mostram o peso de cada balde e os gatilhos; Pelotões ganham o selo CAPITAL DE RISCO.

## 2.14 · Fala completa e objetiva

- O Manuel não para mais no meio: falas longas são divididas em partes de frases completas (até ~450 caracteres) e tocadas em sequência — voz Gemini (busca a próxima parte enquanto a atual toca), Android nativo (parte a parte) e navegador. Acabou o corte em 900 caracteres.
- Relatórios de 4 seções (leitura do dia, aporte) são falados em versão objetiva — patrimônio, caixa/RF e trava, resultado do dia, renda passiva, até 2 alertas, a ordem do aporte e o próximo marco — enquanto o texto completo fica no console. A legenda acompanha a parte que está sendo dita.

## 2.13 · Conferência com o banco pelo Manuel

- "Ajuste o caixa para 0,86" / "ajuste a renda fixa para 780,20": o Manuel calcula a diferença contra a base e prepara o ajuste (ajuste de caixa ou correção de RF, com nota), que só grava com "Confirmar".
- "Conferir nubank: ações 5408,37 · renda fixa 780,20 · caixa 0,86": compara base × banco em RV, RF, caixa e total, diz se a diferença de RV é só horário de cotação (< 0,5%) ou quantidade, lista a base por ativo (qtd × preço usado) e sugere os ajustes. Não altera nada.

## 2.12 · Legenda sincronizada com a voz

- Enquanto o Manuel fala, a legenda mostra só o trecho que está sendo dito, em texto legível (R$ 5.313,58, 7,3%, não "5.313 reais e 58 centavos"), trocando suavemente com a voz. Funciona com a voz Gemini (tempo do áudio), a do navegador e a nativa do Android (marcas de palavra).
- Frases longas quebram em pedaços de até ~2 linhas, sem cortar dentro de parênteses nem em abreviações; o título da seção do relatório aparece acima ("Status do Núcleo") e um contador discreto mostra o progresso (3/12). Sem o texto inteiro fixo nem cortes no fim.

## 2.11 · Renda passiva total (RV + RF)

- **2.11.1:** a quebra RV / RF (líq.) fica em duas linhas, sem cortes. Cada posição tem alvo individual da matriz (FIIs: 10% tijolo + 10% papel; nos outros blocos, o alvo do bloco dividido entre os ativos da carteira), usado no banner do núcleo, que mostra "bloco congelado" quando o bloco passou do teto.
- Rendimento mensal líquido da renda fixa: `saldo_rf × ((1 + taxa × (1 − IR))^(1/12) − 1)`, com taxa CDI/Selic configurável (`settings.matriz.taxa_rf_anual`, padrão 13,75% a.a.) e IR de 15% (`ir_rf`). Só o saldo registrado como renda fixa rende; caixa parado rende R$ 0.
- Cockpit: "Renda mensal" mostra a renda passiva total, a quebra "RV · RF (líq.)" e o DY consolidado sobre RV + RF. "Próximo marco" e o Radar de Escala passam a usar RV + RF, então cada aplicação em renda fixa avança a barra na hora.

## 2.10 · Pelotões em ordem de compra

- A lista "Todos os pelotões" segue a ordem de compra teórica da matriz 5x20 (`fila_compra` no estado): 1º a próxima compra da ordem do aporte mensal; depois a fila (bloco mais abaixo do alvo; dentro dele, abaixo do PM primeiro e alta >2% no dia para trás); depois os que aguardam (bloco no alvo ou acima dele, abaixo do teto); por último os de blocos acima do teto, que não recebem aporte.
- Cada pelotão mostra o número na fila, o selo (PRÓXIMA COMPRA, NA FILA, AGUARDA, BLOCO CONGELADO) e o motivo. Recalcula a cada cotação.

## 2.9 · Matriz 5x20 e as 6 regras invioláveis

- **Nova identidade do Manuel:** cérebro quantitativo e auditor de risco. Missão: R$ 20.000/mês em proventos sustentáveis (patrimônio alvo R$ 2.400.000 a DY de 10% a.a.). Direto, numérico, sem floreios.
- **Matriz 5x20** (`src/matriz.ts`, sobreponível por `settings.matriz`), medida sobre o patrimônio total: Caixa/Renda Fixa (alvo 20%, mínimo 15%), Bancos, Energia, FIIs (10% tijolo + 10% papel) e Crescimento/ETFs — alvo 20%, teto 25% cada.
- **Regras no motor:**
  1. trava de caixa: Caixa/RF < 15% → 50% de todo aporte vai para renda fixa e o caixa existente não compra renda variável;
  2. bloco acima de 25% fica congelado para aportes (proventos vão para os blocos abaixo do alvo);
  3. anti-FOMO: bloco mais distante abaixo do alvo e, dentro dele, ativo abaixo do PM ou em correção; alta >2% no dia sai da frente;
  4. Magic Number só para FIIs, bancos e energia;
  5. anti-pulverização: abaixo de R$ 25 mil, nenhum ticker novo e no máximo 2 destinos (Caixa + 1 ativo);
  6. nunca vende para rebalancear.
  Nenhum ativo congelado individualmente (BBAS3 e BITC11 descongelados na 2.9.1); só blocos acima do teto.
- **Renda fixa no razão:** novos lançamentos "RF: aplicar" (caixa → RF), "RF: resgatar" (RF → caixa) e "RF: saldo/rendimento" (saldo já existente fora do app ou rendimento). Também por texto: "apliquei 250 no tesouro selic", "tenho 3000 em renda fixa".
- **Relatório obrigatório** (leitura do dia e aporte): 1. Status do Núcleo · 2. Alertas de Risco · 3. Ordem de Execução · 4. Radar de Escala (R$ 100 → 500 → 1.000 → 5.000 → 20.000/mês). A saudação falada usa um resumo dele.
- **Cockpit:** cartão da Matriz 5x20 (peso × alvo × teto por bloco) e cartão da Ordem de Execução do aporte mensal, com atalhos para registrar a compra e a aplicação em RF.
- Migração `0006_renda_fixa.sql` amplia os tipos do razão preservando todos os lançamentos.

## 2.8 · Manuel como Estrategista C-Level e o Plano de Guerra no motor

- **Nova identidade do Manuel:** Estrategista Financeiro C-Level e Auditor de Risco. Fala direto, em linguagem de negócios, sem "Senhor", sem "Comandante" e sem clichês militares; exige dados reais antes de dar veredito.
- **Parecer do Board:** toda avaliação de aporte, investimento ou projeto sai em 4 seções fixas: Resumo Executivo C-Level, Análise Quantitativa, Análise Qualitativa e O Veredito do Board (Aprovado / Reprovado / Necessita de Dados Operacionais). O motor local já responde assim sem gastar IA.
- **Plano de Guerra no motor de compras** (`POLITICA_PADRAO`, sobreponível por `settings.politica`):
  - só Fase 1 (WEGE3, BTLG11, NDIV11, ITUB4, CMIG4) até R$ 8.000 de patrimônio;
  - BBAS3 e BITC11 congelados (sem aporte, sem venda);
  - compra sempre o mais distante abaixo do peso-alvo, em pontos percentuais do patrimônio; empate técnico (≤0,5 pp) → BTLG11, depois CMIG4;
  - se o caixa não paga 1 cota do 1º da fila, **acumula** (não desvia para um ativo mais barato);
  - proventos 100% reinvestidos; nunca vende.
- O cockpit mostra a fila e quanto falta quando o caixa está acumulando.

## 2.7 · Manuel sente a carteira, responde ao toque e avisa sozinho

- **2.7.4 · brilho no console:** no console do Manuel o rosto, a malha e os anéis dourados ficam mais contidos (o brilho somado estourava na tela menor); a tela cheia continua igual.
- **2.7.3 · voz no Android:** o WebView do Android não fala pela voz do navegador; agora o Manuel usa o motor de voz do próprio telemóvel (pt-BR, voz masculina quando houver), com a boca acompanhando as palavras.
- **2.7.2 · tela limpa e microfone:** saíram os botões flutuantes (microfone e ＋); registrar continua em Mais → Registrar e falar com o Manuel pela aba do topo ou pelo console. No Android, o app pede o microfone antes de ouvir e, se o sistema estiver bloqueando, mostra o aviso com o botão "Abrir permissões" (vai direto à tela do app nas configurações).
- **2.7.1 · Windows sem moldura:** a barra de título do Windows sumiu; o HUD vai até a borda da tela e os botões minimizar/maximizar/fechar ficam no canto, nas cores do app. Arrastar a barra do topo move a janela, dois cliques maximizam e F11 deixa em tela cheia total.
- **Clima da carteira:** a expressão (sério, neutro, confiante, atento) e a cor do brilho atrás da cabeça acompanham o resultado do dia: âmbar em queda, verde-água em alta. Atualiza a cada carga de dados e no radar ao vivo.
- **Toques no avatar:** um toque chama o Manuel (ele olha para onde tocou, acena e escuta); tocar enquanto ele fala o cala; dois toques pedem a leitura do dia. No terminal em tela cheia, tocar no rosto não fecha mais (fecha no ✕ ou puxando para cima).
- **Dados holográficos:** quando ele cita um ativo, o patrimônio, o caixa ou a renda, cartões com o valor flutuam ao redor do rosto por alguns segundos (verde em alta, âmbar em queda).
- **Avisos proativos:** alertas críticos e movimentos de 3% ou mais num pelotão acendem a aba em vermelho com o número de avisos e mostram um aviso rápido. Ao abrir, o Manuel lê os avisos primeiro. Cada aviso aparece uma vez por dia; ele nunca fala sem ser chamado. Com o app aberto, olha o mercado a cada 10 minutos.

## 2.6 · Manuel vivo no console e terminal deslizante

- **Avatar no console:** o busto 3D fica no topo do console do Manuel. Ao digitar ou rolar a conversa, encolhe para só o rosto e fica preso no topo (sem anéis e com menos brilho, para não estourar em tela pequena).
- **Estados visíveis:** prontidão, ouvindo, analisando (enquanto a resposta é preparada) e falando.
- **Gestos:** acena "sim" ao confirmar uma proposta, "não" ao recusar ou em erro, e inclina a cabeça em dúvida quando precisa de mais dados.
- **Olhar:** acompanha o dedo ou o ponteiro e olha para a caixa de texto quando o Comandante começa a escrever.
- **Terminal deslizante:** em todas as telas (menos no próprio console) há uma aba discreta com um ponto âmbar a piscar, logo abaixo da barra do topo. Um toque, ou puxar a barra para baixo, faz o Manuel descer em tela cheia (0,5 s, easing `cubic-bezier(.32,.72,0,1)`), com fundo preto quase opaco, estado no cabeçalho, ✕ para fechar, a última fala ou a leitura do dia em texto e o botão "segure para falar". Puxar para cima recolhe.

## 2.5 · Manuel em malha 3D

- **Rosto 3D "malha reativa":** cabeça em malha de fios com nós luminosos, olhos âmbar brilhando, busto em nuvem de pontos, anéis dourados com faíscas e poeira de dados. WebGL (three.js), carregado só quando o rosto abre.
- **Expressões de verdade:** a cabeça tem 52 expressões (padrão ARKit). A boca usa abrir mandíbula, arredondar, franzir e esticar conforme o visema e o volume da voz; sobrancelhas, sorriso, piscadas e olhar vêm do humor do dia e do dedo/mouse.
- **Por camadas:** aparelho forte (ex.: S24 Ultra) com brilho (bloom) e mais partículas; médio sem brilho; fraco ou "reduzir movimento" fica no rosto de fios 2D. Enquanto o 3D carrega, o 2D aparece.
- **2.5.1 · energia:** plexo ~4× mais denso (malha subdividida que mantém as expressões), brasas subindo dos olhos âmbar, rosto se desfazendo em faíscas pelas laterais, rastros rápidos de luz, cometas dourados com cauda nos anéis, brilho volumétrico atrás da cabeça e telemetria holográfica real ao fundo (patrimônio, caixa, ativos, zona e variação do dia).
- **2.5.2 · como no conceito:** íris âmbar com pupila escura, fibras e reflexo (sem estourar), pescoço e ombros em malha de plexo que some para baixo, anéis dourados com linha nítida além das partículas, mais contraste (menos bloom) e botão em degradê com ícone de microfone.
- **2.5.3 · volume:** sombreamento 3D próprio na malha (luz de frente-cima, laterais e sob o nariz/queixo mais escuras) com brilho azul profundo na silhueta, seguindo as expressões; bokeh ao fundo; menos estouro de brilho.
- **2.5.4 · como na referência:** nós irregulares e cintilantes (tamanho e brilho variam e piscam), busto em plexo irregular (pontos ligados aos vizinhos), anéis dourados largos e incandescentes cruzando o rosto, rastro horizontal de luz nos olhos e borda turquesa.
- **2.5.5 · corpo humano:** pescoço mais fino que a mandíbula e nascendo por trás dela, trapézio descendo até ombros arredondados, clavículas e esternocleidomastoideos discretos; tudo gerado de um lado e espelhado (simetria perfeita); o busto quase não gira com a cabeça.
- **2.5.6 · arte final ("A Arte da Guerra"):** o Comandante escolheu o busto "armadura": esternocleidomastoideos, clavículas, trapézio, deltoides, base do peitoral e esterno em linhas fortes, como placas; simétrico (espelhado).
- Créditos: cabeça de exemplo "facecap" do three.js (Face Cap, Bannaflak), sem texturas.

## 2.4 · "Hey Manuel"

- **Escuta contínua opcional** (Ajustes → M.A.N.U.E.L.): com o app aberto, o Manuel atende a "olá Manuel", "ei Manuel", "bom dia Manuel"… sem tocar em nada. Bipe, o rosto aparece ouvindo, você fala o pedido; ele responde e, se fizer uma pergunta, já volta a ouvir.
- **Grátis e no aparelho:** motor Vosk com o modelo pequeno de português (~31 MB, baixado uma vez e guardado). Nada de áudio sai do aparelho na escuta; o pedido em si usa o mesmo caminho do microfone (Android nativo, Chrome ou Gemini no Windows).
- **Menos alarmes falsos:** gramática fechada só com as frases de chamada, confiança mínima na palavra "manuel" e palavras parecidas ("manual", "animal") que não chamam.
- **Economia:** pausa quando a tela some, quando o Manuel fala e quando o microfone é usado; o rosto fecha sozinho 15 s depois de terminar. Indicador no topo; tocar nele desliga.
- Teste de ponta a ponta no GitHub Actions: falas geradas por voz sintética tocadas num microfone falso (7 casos: 4 chamadas, 3 frases que não podem chamar).

## 2.3 · Manuel fala, ouve e aparece

- **Segure para falar:** botão de microfone em todas as telas e no console. Toque curto ouve por até 8 s; segurar ouve até soltar. No Android usa o reconhecedor do próprio telemóvel (grátis); no Chrome, o do navegador; no Windows, grava e o Gemini transcreve (conta no uso de IA do dia).
- **Chamada e comandos:** "hey Manuel", "bom dia Manuel", "Manuel, leitura do dia". "Vamos registrar um aporte" → ele pergunta o valor → repete a proposta → só "confirmo" (ou o botão) grava. Números falados por extenso viram algarismos ("noventa e sete e oitenta" → 97,80).
- **Rosto de fios em tela cheia:** quando fala por voz, o Manuel toma a tela como um rosto feito dos fios do núcleo, com rodas em volta. Boca por visemas do português, sincronizada com o áudio (volume real na voz natural; início de cada palavra na voz do aparelho). Olhar que segue o dedo, piscar, e humor pelo dia da carteira (confiante, neutro, atento, sério). Legenda sempre visível.
- **Cumprimento diário:** ao abrir o app pela primeira vez no dia, saudação + leitura do dia (motor local, 0 tokens) + uma frase de motivação. Toque interrompe.
- **Limpar conversa** sem confirmação, com 5 s para desfazer.
- Preferências por aparelho em Ajustes → M.A.N.U.E.L.: rosto em tela cheia, cumprimento diário e botão de microfone.
- "Hey Manuel" com o app aberto, sem tocar em nada (escuta contínua), fica para a próxima fase.

## 2.2 · Núcleo vivo em alta resolução

- **Resolução nativa:** em aparelhos fortes (8 núcleos ou mais, como o Galaxy S24 Ultra), o toro é desenhado na densidade real da tela, até 3×, em vez de 0,8× como antes no celular.
- **Movimento orgânico:** o toro respira, cada fio ondula e escorre pelo anel no seu próprio ritmo, pulsos de luz correm pelos fios e as pontas cintilam. Fios em curva suave, sem quinas.
- **Holograma:** mistura aditiva com uma passada de brilho; profundidade com fios mais finos e apagados no fundo.
- **Até ~1.000 fios a 60 quadros/s** nos aparelhos fortes. Se o aparelho não acompanhar, o app desliga o brilho, depois reduz fios e resolução, sozinho. Vibração curta ao selecionar e ao segurar.
- A ideia é a mesma: cada fio é patrimônio de um ativo, na proporção do valor e na cor da classe.

## 2.1 · M.A.N.U.E.L. agente, sem voz dobrada

- **Corrigido:** clicar "ouvir" de novo enquanto a fala anterior ainda carregava fazia duas vozes tocarem juntas. Agora cada pedido tem uma geração própria: só o mais novo toca, e o botão mostra "⏳ carregando…" enquanto espera.
- **M.A.N.U.E.L. deixa de ser só um leitor de números:** antes, sem o prefixo "ia:", toda mensagem caía no motor local — mesmo perguntas abertas, de opinião ou de bate-papo, que voltavam com "use ia: para isso". Agora só o que é dado puro e determinístico (leitura, zona, Magic Number, marcos, renda, um ativo) é respondido localmente, de graça; qualquer coisa que peça interpretação, sugestão ou cenário vai direto para a IA, sem precisar de prefixo.
- **Personalidade mais alerta:** o prompt do sistema passa a pedir que M.A.N.U.E.L. leia o cenário e sugira um movimento ou aponte um alerta por conta própria, não só responda o que foi perguntado — com humor leve nas horas boas e seriedade total em perdas, caixa no vermelho ou decisões de risco.

## 2.0.1 · Núcleo em toro

- O centro do cockpit trocou os anéis por um **toro 3D de fios**, inspirado num painel de pesquisa. Cada fio é uma parte do patrimônio de um ativo, na proporção do valor, colorido pela classe: dourado para FIIs, branco para ações, violeta para ETF e ciano para cripto.
- O patrimônio fica no furo do toro, e as chamadas nos cantos continuam: marco, maior pelotão e zona de ataque.
- Uma mira percorre os ativos (compras do plano primeiro), com um rótulo do candidato embaixo.
- **Interativo (2.0.2):**
  - **Arrastar** gira o toro, com inércia; no mouse, arrastar na vertical também inclina.
  - **Tocar** ou clicar num fio seleciona o ativo: os fios dele acendem em dourado e abre um painel com preço, variação, cotas, PM, valor, renda, Magic Number e peso contra o alvo.
  - **Segurar** faz uma varredura: o toro cresce, acelera e acende; ao soltar, volta ao normal.
  - **Passar o mouse** no PC realça o ativo sob o cursor.
- O resto do app não mudou. O painel completo da 2.0.0 foi desfeito, e o código dele fica no histórico do repositório.
- **Leve:**
  - até 24 quadros/s (20 no celular), só com o núcleo visível;
  - menos fios se o aparelho não acompanhar;
  - parado com "reduzir movimento", mas ainda responde ao toque.

## 1.9 · Voz J.A.R.V.I.S.

- **Voz natural masculina:** a voz padrão passa a ser a do Gemini. A instrução de estilo pede português do Brasil, um mordomo digital elegante, humor seco e um ritmo fluido.
  - Há oito timbres masculinos, e Charon é o padrão.
  - A voz do aparelho continua como alternativa grátis e offline, com escolha da voz em Ajustes, guardada só naquele aparelho.
- **Leitura sem tropeços:** antes de falar, o texto é preparado.
  - Valores em dinheiro viram "reais e centavos", "/mês" vira "por mês" e "%" vira "por cento".
  - Siglas como PM e DY são lidas por extenso, e tickers são separados ("BTLG 11").
  - Marcadores, símbolos e quebras de linha deixam de causar pausas.
  - Na voz do aparelho, a fala é dividida só em frases completas.
- **Humor:** o M.A.N.U.E.L. ganhou a personalidade de J.A.R.V.I.S., com uma tirada curta no fim das respostas, nunca no lugar dos dados. Isso vale para as respostas locais e para as da IA.
- Ouvir de novo a mesma resposta não gera outra chamada, e Ajustes tem o botão "Testar voz".
- **1.9.1:** a voz natural deixou de ler a instrução de estilo: o pedido segue o formato do guia do Gemini, em que só o trecho TRANSCRIPT é falado. O núcleo do cockpit passou a girar por animação CSS, sem JavaScript a cada quadro, e o uso da CPU parada caiu de ~63% para ~2% num celular simulado 4× mais lento.

## 1.8 · Núcleo Ophanim

- **Cockpit:** o núcleo virou "rodas dentro de rodas": três anéis neon que giram em sentidos opostos, com esferas-olho e chamadas em cotovelo até os cantos (valores com ícone de olho, como num HUD).
  - Interno (verde): pelotões em zona de ataque.
  - Médio (âmbar): maior pelotão, com a marca do teto.
  - Externo (ciano): rumo ao marco.
- **Olhos (nós de dados):** pulsam nos anéis. No mouse ou no toque, o anel desacelera até parar e abre um painel holográfico.
  - Anel interno: um olho por pelotão, com zona, preço, PM, teto e variação do dia.
  - Anel médio: os maiores pesos.
  - Anel externo: marco, renda, meta final, próximo aporte e Magic Number.
- **Leve:** cada anel é girado pela GPU, o brilho fica numa camada parada, e tudo para com a janela escondida ou com "reduzir movimento" ligado.
- **React:** `componentes/OphanimCore.tsx` traz o mesmo núcleo em React + Tailwind + framer-motion, para usar em outros projetos.

## 1.7 · M.A.N.U.E.L. econômico

- **Respostas locais, 0 tokens:** o próprio motor do app responde as perguntas da carteira sem chamar a IA. Entram aqui a leitura do dia, onde aplicar um aporte, a zona de ataque, o Magic Number, os marcos e a projeção, a renda, a fila de oportunidades e um ativo específico.
- **Lançamentos em texto sem IA:** frases como "comprei 3 BTLG11 a 97,80", "recebi R$ 12,35 do MXRF11" e "aportei 500" viram proposta para confirmar.
- **IA só com `ia:` (1.7.1):** no modo econômico, a IA externa só é chamada quando a mensagem começa com `ia:`. Sem o prefixo, o motor responde. Pedidos de "próximos passos" ou "chegar a R$ X/mês" saem como plano, e perguntas que não reconhece viram panorama com a dica do `ia:`. Com o prefixo, a IA recebe só as 2 últimas falas e um dossiê de ~600 tokens.
- **Contexto enxuto:** o dossiê, o histórico e as ferramentas foram compactados, e a resposta tem teto de tamanho. Uma consulta à IA caiu de cerca de 5,2k para 1,5k tokens.
- **Gemini sem travar no limite:**
  - O Flash-Lite, mais barato e com cota maior, vem primeiro.
  - Ao bater no limite (429), o app passa na hora para outro modelo, que tem cota própria.
  - O modelo esgotado fica de fora até a cota voltar.
- **Cache:** a mesma pesquisa em 12 h e a mesma pergunta com a mesma carteira em 1 h não gastam de novo. O Claude usa cache de prompt.
- **Controle:** modo econômico (ligado por padrão), consultas por dia e teto de tokens por dia, em Ajustes → Configuração do M.A.N.U.E.L.

## 1.5 · Nuvem e Android

- **Nuvem própria** (Cloudflare Worker + D1, plano gratuito): o PC e o celular usam os mesmos dados.
- **Aparelhos pareados:** o primeiro entra com o código de configuração (`INSA_SETUP_TOKEN`). Os seguintes entram com um código de 8 dígitos gerado num aparelho já conectado, que vale 10 minutos e uma única vez. Cada aparelho pode ser desconectado em Ajustes.
- **App Android (APK)** compilado pelo GitHub e anexado ao release de cada versão. As telas novas chegam pela nuvem, sem reinstalar.
- **Windows → nuvem:** em Ajustes → Nuvem e celular, envia o razão local e passa a abrir a nuvem. Os dados locais ficam como cópia.

### Ligar a nuvem (uma vez)

1. Crie uma conta grátis em cloudflare.com e abra **Workers & Pages** uma vez, para criar o seu subdomínio `workers.dev`.
2. Em **My Profile → API Tokens**, crie um token com o modelo "Edit Cloudflare Workers" e acrescente a permissão **D1: Edit**.
3. No GitHub, em `insa-command` → **Settings → Secrets and variables → Actions**, crie estes segredos:
   - `CLOUDFLARE_API_TOKEN`: o token do passo 2.
   - `CLOUDFLARE_ACCOUNT_ID`: o ID da conta, que fica à direita no painel da Cloudflare.
   - `INSA_SETUP_TOKEN`: uma senha longa inventada por você. Serve para conectar o primeiro aparelho e para proteger a chave do APK.
   - `GEMINI_API_KEY`: obrigatório.
   - `ANTHROPIC_API_KEY` e `BRAPI_TOKEN`: opcionais.
4. Em **Actions → Nuvem e Android → Run workflow**, rode o workflow. Ele publica a nuvem, mostra o endereço e anexa o APK ao release.

## 1.3 · HUD tático

- **Visual novo:**
  - fundo abissal com grade e varredura;
  - painéis com cantos chanfrados e colchetes de mira;
  - linhas holográficas em ciano e detalhes âmbar de reator.
- **Núcleo do cockpit:** um reator de anéis concêntricos com o patrimônio no centro. O anel externo mostra o progresso rumo ao marco, o médio a concentração do maior pelotão contra o teto, e o interno os pelotões em zona de ataque.
- **Faixa de cotações** correndo no topo, com as posições e as referências do radar. Para quando o mouse passa por cima.
- **Sequência de inicialização** ao desbloquear e **avatar holográfico** do M.A.N.U.E.L., que acelera ao analisar e mostra ondas ao falar.
- **Acessibilidade:** a opção "reduzir movimento" do sistema desliga todas as animações.

## 1.2 · M.A.N.U.E.L.

- **Console de IA:** o cérebro é o Claude (Sonnet 5.5) e o Gemini assume se o Claude falhar. O dossiê da carteira entra como dado, nunca como instrução.
- **Ferramentas:**
  - simular aporte;
  - focar ativo;
  - varrer oportunidades da fase;
  - pesquisar com fontes, feita pelo Gemini com Google Search e com as fontes citadas;
  - propor lançamento.
- **Lançamentos só com o seu clique:** a IA prepara a proposta com a prévia antes/depois, e você confirma ou recusa. Cada proposta só pode ser confirmada uma vez e é revalidada contra o razão no momento da confirmação.
- **Voz:** a do Windows (grátis, offline) ou a voz natural do Gemini (TTS). Pode falar as respostas automaticamente.
- **Custos sob controle:** limite diário de mensagens e contador de tokens do dia.

## 1.1

- **Radar ao vivo:**
  - Cotações a cada 60 s no pregão (o painel se renova a cada 30 s).
  - Referências: Ibovespa, IFIX, dólar, bitcoin e S&P 500.
  - Mini-gráfico intradiário, resultado do dia em R$ e contagem regressiva para a abertura ou o fechamento.
  - Aviso: dados gratuitos da B3 chegam com até ~15 min de atraso. Dólar e bitcoin são quase em tempo real.
- **Estratégia:**
  - O plano de crescimento completo dentro do app: decisões em vigor, caixa de proventos, roteiro de 12 meses (com "onde você está"), calendário de proventos, candidatos da Fase 2, tributação, riscos e metas.
  - O histórico do INSA Wallet também fica disponível, como arquivo de referência.
- **Migração do INSA Wallet:**
  - Importa um arquivo `.json` privado.
  - Antes de gravar, há uma tela de conferência com quantidade e preço médio editáveis, alertas de divergência e o caixa informado.
  - Substitui o razão anulando os lançamentos antigos, sem apagar nada, e faz uma cópia completa do banco antes.
- O instalador **não leva nenhum dado da carteira**: pode ser publicado com segurança.

## Origem · do INSA Wallet (Manus) ao INSA Command

| | INSA Wallet (Manus) | INSA Command |
|---|---|---|
| Privacidade | `/api/portfolio` e PDFs **públicos**, modo público por padrão | Tudo fechado; só o dono entra |
| Login | OAuth do Manus → Google | Passkey (biometria), dono único |
| Rastreadores | Plausible + manus-analytics | Nenhum. Fontes servidas pelo próprio app |
| Dados | Fotografia estática gerada offline | Livro-razão vivo; posições, PM e caixa são derivados |
| Renda | Só estimada | Estimada **e** recebida (lançamentos reais) |
| Lançamentos | — | Prévia do efeito antes de gravar; anulação com trilha |
| Cotações | Yahoo | brapi.dev (B3) + Yahoo de reserva, atraso medido |
| Peso do app | 412 KB de JS | 35 KB (12 KB comprimido) |
| Hospedagem | Presa ao Manus | Sua conta Cloudflare (plano gratuito) |
