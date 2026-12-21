// Conselho de Mestres do INSA Dividend Army: o que cada um ensina e onde isso já é regra no app.
// Soma-se às 5 lentes do dono (com seus pesos) e aos 4 pilares — nada substitui nada.

export interface Mestre { nome: string; escola: string; ensina: string; no_app: string }

export const MESTRES: Mestre[] = [
  { nome: 'Luiz Barsi Filho', escola: 'renda / carteira previdenciária',
    ensina: 'Ações de boas pagadoras em setores perenes (bancos, energia, saneamento, seguros, telecom); comprar na baixa; reinvestir todo dividendo; não vender boa empresa.',
    no_app: 'Blocos Bancos e Energia da matriz, DRIP de 100%, anti-FOMO (compra em correção), regra 6 (sem vendas na Base).' },
  { nome: 'Décio Bazin', escola: 'dividendos com preço justo',
    ensina: 'Dividend yield mínimo de 6%: preço teto = dividendo médio ÷ 0,06; fugir de empresas endividadas e de modismos.',
    no_app: 'Teto Bazin e zona de ataque; pagador acima do teto vai para o fim da fila (margem de segurança).' },
  { nome: 'Warren Buffett', escola: 'valor e qualidade',
    ensina: 'Regra nº 1: não perder dinheiro. Negócios com vantagem durável, dentro do círculo de competência, comprados com margem de segurança e mantidos por muito tempo; ganancioso quando os outros têm medo.',
    no_app: 'Preservação antes de retorno, compra em queda com tese intacta, horizonte longo e foco em fluxo de caixa.' },
  { nome: 'Benjamin Graham', escola: 'investidor defensivo',
    ensina: 'O "Sr. Mercado" oferece preços, não ordens; margem de segurança; diversificação e disciplina do investidor defensivo.',
    no_app: 'Ruído diário fora da decisão, diversificação em 5 blocos, nada comprado sem margem.' },
  { nome: 'Charlie Munger', escola: 'inversão e paciência',
    ensina: 'Inverter: primeiro evitar os erros estúpidos; entender incentivos; paciência para esperar a boa oportunidade.',
    no_app: 'Filtro de risco e viés antes de cada decisão; travas que impedem o erro antes de buscar o acerto.' },
  { nome: 'Peter Lynch', escola: 'conheça o que você tem',
    ensina: 'Saber explicar a tese em dois minutos; acompanhar os fundamentos, não a cotação.',
    no_app: 'Tese escrita para o Capital de Risco; protocolo exige fundamento antes da compra.' },
  { nome: 'John Bogle', escola: 'custos e longo prazo',
    ensina: 'Custos, taxas e impostos corroem o retorno composto; simplicidade; ficar no curso.',
    no_app: 'Pouco giro, no máximo 2 destinos por aporte, ordem limitada, sem vender para rebalancear.' },
  { nome: 'Morgan Housel', escola: 'psicologia financeira',
    ensina: 'Sobreviver é o que permite o composto agir; margem para o erro; ser razoável vale mais que ser racional no papel.',
    no_app: 'Trava de caixa (mínimo 15%), Base Patrimonial separada do risco.' },
  { nome: 'Ray Dalio', escola: 'diversificação e ciclos',
    ensina: 'Poucos fluxos de retorno bons e descorrelacionados reduzem o risco sem matar o retorno; entender o ciclo de juros e dívida.',
    no_app: 'Matriz 5x20 com tetos por bloco; leitura de Selic e inflação no custo de capital.' },
  { nome: 'Jim Simons', escola: 'disciplina quantitativa',
    ensina: 'Regras sistemáticas, sem emoção, testadas nos dados.',
    no_app: 'Motor de alocação determinístico: a fila sai das regras, não do humor do dia.' },
  { nome: 'Fora da Curva (gestores brasileiros)', escola: 'fundamentos e macro no Brasil',
    ensina: 'Rigor de análise em mercado volátil, contra a manada; juros, câmbio e risco político no preço; tese morre quando os fatos mudam.',
    no_app: 'Margem de segurança no preço, revisão de tese, macro na análise.' },
  { nome: 'Max Gunther (Axiomas de Zurique)', escola: 'risco assimétrico',
    ensina: 'Cortar a perda pequena; realizar parte do lucro sem esperar o topo; desconfiar de previsões e padrões.',
    no_app: 'Capital de Risco: teto de 5%, sem aportes novos (decisão de 21/12/2026), revisão a −20%, corte a −80%, realização de 1/3 a +50%.' },
];

export const textoMestres = () => MESTRES.map(m => `${m.nome} (${m.escola}): ${m.ensina} → ${m.no_app}`).join('\n');
