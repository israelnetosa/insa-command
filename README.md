# INSA Command

Centro de comando **privado** da carteira INSA Dividend Army: livro-razão vivo, Matriz 5x20, agentes de análise e o assistente **M.A.N.U.E.L.**, com voz.

Roda na nuvem própria (Cloudflare Worker + D1), no celular (APK Android), no navegador (PWA) e no Windows (Electron, com dados locais).

- Histórico de versões: [CHANGELOG.md](CHANGELOG.md)
- Arquitetura e regras do código: [docs/ARQUITETURA.md](docs/ARQUITETURA.md)
- Caminho para multi-cliente (SaaS): [docs/SAAS.md](docs/SAAS.md)

## O que o app faz

| Tela | Para quê |
|---|---|
| **Cockpit** | Patrimônio, resultado do dia, renda passiva (RV + RF), não realizado (custo → mercado), próximo marco, ordem do mês, Matriz e condições |
| **QG** | Escritório vivo: 8 agentes analisam em turnos (mercado, zona de ataque, matriz, viés, travas, razão, mestres) e o chefe assina o veredito |
| **Pelotões** | Cada ativo em ordem de compra teórica, com PM → mercado, resultado, peso no patrimônio e Magic Number |
| **Radar** | Mercado ao vivo (B3, índices, dólar, bitcoin) |
| **M.A.N.U.E.L.** | Aba de cima, em qualquer tela: rosto, voz, avisos, leitura do dia e conversa por texto (⌨ escrever) |
| **Mais** | Registrar, Estratégia, Livro-razão, Plano, Ajustes (IA, Open Finance, aparelhos) |

## Regras que o código garante

1. **Nenhum lançamento é gravado sem prévia e confirmação explícita.**
2. **Nada é apagado:** lançamentos errados são anulados, com trilha de auditoria.
3. **O app nunca envia ordens à corretora.** O Open Finance (Pluggy) é só leitura.
4. **Dados da carteira nunca vão para o repositório** (o repositório é público). Segredos só nos Secrets do GitHub e da Cloudflare.

## Comandos

```bash
npm ci
npm run check       # tipos (tsc) + lint (eslint) + testes (node:test) — obrigatório antes de publicar
npm run dev         # local em http://127.0.0.1:8787 (crie .dev.vars com SETUP_TOKEN=...)
npm run db:local    # aplica as migrações no D1 local
npm run deploy      # build + check + publicação na Cloudflare
npm run dist:win    # instalador do Windows
```

## Publicar

O caminho normal é o GitHub Actions:

- **Push na `main`** com mudança em `src/`, `web/`, `public/` ou `migrations/`: o workflow **Nuvem e Android** roda `npm run check`, aplica as migrações, publica o Worker e gera o APK.
- **Nova `version` no `package.json`**: o workflow **Publicar** compila o instalador do Windows e cria o release. Os apps instalados se atualizam sozinhos.

### Ligar a nuvem pela primeira vez

1. Crie uma conta grátis em cloudflare.com e abra **Workers & Pages** uma vez, para criar o subdomínio `workers.dev`.
2. Crie um token de API com o modelo "Edit Cloudflare Workers" e a permissão **D1: Edit**.
3. No GitHub, em **Settings → Secrets and variables → Actions**, crie:
   - `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`
   - `INSA_SETUP_TOKEN`: uma senha longa, para conectar o primeiro aparelho
   - `GEMINI_API_KEY` (obrigatório); `ANTHROPIC_API_KEY`, `BRAPI_TOKEN`, `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET` (opcionais)
4. Rode **Actions → Nuvem e Android → Run workflow**.

### Primeiro acesso

1. Abra o endereço, digite o código de configuração e crie a passkey (biometria).
2. Em **Ajustes → Migração**, importe o seu `insa-migracao-….json` (privado, nunca vai para o repositório).
3. Nos outros aparelhos, use **Ajustes → Adicionar este dispositivo** a partir de uma sessão aberta.

> A passkey fica presa ao domínio. Se for usar um domínio próprio, configure-o **antes** de criar a passkey.

**Camada extra recomendada:** coloque o app atrás do Cloudflare Access (Zero Trust → Access → Applications), com login por código no e-mail.

## App de Windows

Instale com `INSA-Command-Setup-x.y.z.exe`. Os dados ficam em `%APPDATA%\INSA Command\insa.sqlite`, o acesso tem PIN com bloqueio automático, as chaves de IA ficam cifradas pelo Windows (DPAPI) e não há porta de rede aberta (protocolo interno `insa://`). Em **Ajustes → Nuvem e celular**, o app pode passar a usar a nuvem.
