# Organização Financeira Mensal

Aplicação web/mobile de gestão financeira pessoal e familiar construída em **Node.js + Express** com interface em **Material Design 3** (biblioteca oficial `@material/web` do Google, empacotada com `esbuild`) e gráficos em `Chart.js`, pronta para publicação na **Vercel**.

## Recursos

- **7 módulos integrados:** Resumo Executivo (com gráfico horizontal *Gasto Real vs. Teto* e edição inline de tetos), Entradas e Gastos (com busca, filtro por status, ordenação cronológica e projeção de parcelas de cartão/dívidas), Cartão de Crédito, Dívidas Ativas, Investimentos, Planejamento (Provisões e Assinaturas) e Metas e Patrimônio.
- **Produtividade e Usabilidade:** Botão `+` flutuante de inserção rápida, ações de 1 clique na tabela (*Marcar como Pago/Recebido*, `+1 parcela paga`), `Desfazer` (Undo) em exclusões e no avanço de parcelas, avisos contextuais anti-duplicidade para Cartão de Crédito e tour guiado de primeiro uso.
- **Versão Produção vs. Versão Test:** Em produção (`APP_MODE=production`, padrão), o sistema inicia **sem dados pré-carregados** (apenas com os tetos padrão editáveis). Na versão de testes (`APP_MODE=test` / `npm run start:test`), são carregados os dados fictícios de exemplo (`seed.js`).
- **Dark Mode automático:** O tema **Material Design 3** respeita automaticamente a preferência claro/escuro do dispositivo (`prefers-color-scheme: light | dark`), incluindo paleta dos gráficos.
- **Persistência local e em nuvem (Vercel Postgres / Neon):** Armazenamento imediato em `localStorage` com sincronização automática em **PostgreSQL** (`GET/PUT /api/state`) e indicador de status no cabeçalho quando `POSTGRES_URL` / `DATABASE_URL` estiver configurada na Vercel.
- **Filtros globais persistentes:** Botão flutuante para escolher Mês Selecionado (`Janeiro` a `Dezembro`, iniciando no mês corrente), Ano (com projeção automática de parcelas futuras) e Visualização (`Todos (Geral)`, `Ana`, `Giovanni`, `Conjunto`).
- **Autenticação e Segurança:** Login obrigatório com hash `scrypt` e alternância de visibilidade da senha, cookie de sessão `HttpOnly` / `SameSite=Strict` assinado via HMAC-SHA256, proteção CSRF por verificação de `Origin`, headers de segurança (`Helmet` com CSP estrita sem `unsafe-inline`) e rate limiting no endpoint de login.

## Pré-requisitos e Instalação

- **Node.js >= 20**

```bash
npm install
npm run build
```

## Scripts Disponíveis

- `npm run build` — Copia as fontes (`Roboto` e `Material Icons Outlined`) e gera os bundles (`client/build/app.prod.js`, `client/build/app.test.js` e `client/assets/build/login.js`) com `esbuild`.
- `npm start` — Executa o build e inicia a versão de **produção** (sem dados fictícios) na porta `PORT` (padrão `3000`).
- `npm run start:test` — Executa o build e inicia a versão **test** (`APP_MODE=test`, com os dados fictícios pré-carregados).
- `npm run dev` — Inicia o servidor em modo `--watch`.
- `npm test` — Executa o build e roda toda a suíte de testes unitários e de integração (`node --test`).
- `npm run test:coverage` — Roda os testes com relatório de cobertura.
- `npm run hash -- <nova_senha>` — Gera um novo hash `scrypt` para configurar `AUTH_PASSWORD_HASH`.

## Variáveis de Ambiente

Veja `.env.example`:

- `APP_MODE` — `production` (padrão: inicia sem dados fictícios) ou `test` (inicia com dados fictícios de exemplo). Em deploys **Preview** da Vercel (`VERCEL_ENV=preview`), o modo `test` é ativado automaticamente, enquanto **Production** usa sempre a versão vazia.
- `POSTGRES_URL` ou `DATABASE_URL` — String de conexão PostgreSQL (injetada automaticamente ao conectar um banco **Neon / Postgres** na aba **Storage** da Vercel; opcional localmente).
- `SESSION_SECRET` — **Obrigatória em produção** (mínimo 32 caracteres). Exemplo de geração:
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```
- `AUTH_USERNAME` — **Obrigatória.** Nome de usuário permitido (configurado via `.env` local ou Environment Variables na Vercel).
- `AUTH_PASSWORD_HASH` — **Obrigatória.** Hash `scrypt` da senha gerado com `npm run hash -- <sua_senha>` (nunca hardcoded no código).

## Publicação na Vercel

1. Instale a CLI da Vercel e faça login:
   ```bash
   npm i -g vercel
   vercel login
   vercel
   ```
2. No painel da Vercel (**Storage** + **Project Settings → Environment Variables**):
   - Na aba **Storage**, conecte ou crie um banco **Neon / Postgres** (a Vercel injeta `POSTGRES_URL` automaticamente; a tabela `ofm_app_state` de [sql/schema.sql](sql/schema.sql) é criada automaticamente na primeira requisição autenticada, isolando `production` e `test` / `Preview`).
   - Em **Environment Variables**, configure:
     - `AUTH_USERNAME` (usuário de acesso)
     - `AUTH_PASSWORD_HASH` (hash `scrypt` gerado com `npm run hash -- <sua_senha>`)
     - `SESSION_SECRET` (chave aleatória forte com 48+ bytes)
3. Publique em produção:
   ```bash
   vercel --prod
   ```

O arquivo `vercel.json` define `buildCommand: "npm run build"`, `outputDirectory: "public"` e `functions.api/index.js.includeFiles: "client/**"`, garantindo que o bundle protegido em `client/` só seja servido após autenticação via Express.

## Pipeline CI (GitHub Actions) e SonarCloud

O workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) executa `npm ci`, `npm run build` e `npm test`:
- **Gatilhos:** automaticamente em Pull Requests para `main` (`pull_request`) e manualmente em qualquer branch pela aba **Actions** (`workflow_dispatch`).
- **SonarCloud (Quality Gate):** já preparado e comentado em `.github/workflows/ci.yml`, acompanhado do arquivo `sonar-project.properties`. Para ativar posteriormente, crie o projeto no SonarCloud, adicione `SONAR_TOKEN` nos *Secrets* do repositório, preencha `sonar.projectKey` e `sonar.organization` em `sonar-project.properties` e descomente o job `sonarcloud`.

## Avisos Importantes

- **Dados em nuvem vs. `localStorage`:** Com `POSTGRES_URL` / `DATABASE_URL` configurada na Vercel, seus dados sincronizam automaticamente entre PC e celular. Sem banco configurado (por exemplo localmente), os dados ficam salvos no `localStorage` do navegador — utilize **Exportar JSON** e **Importar JSON** para backups manuais.
- **Rate limit em ambiente serverless:** O limitador em memória do Express atua por instância serverless. Em produção na Vercel, recomenda-se ativar também uma regra de rate limiting no **Vercel Firewall** para `/api/auth/login`.
- **Segurança das credenciais:** Nenhuma credencial ou hash de senha fica embutido no código-fonte. Defina `AUTH_USERNAME`, `AUTH_PASSWORD_HASH` e `SESSION_SECRET` no `.env` local (ignorado pelo Git) e nas Environment Variables da Vercel.
