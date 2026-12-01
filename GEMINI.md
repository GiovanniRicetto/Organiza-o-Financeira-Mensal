# GEMINI.md — Organização Financeira Mensal

Este documento define o contexto completo do projeto **Organização Financeira Mensal**, suas regras arquiteturais e os **4 perfis de agentes especialistas** que devem orientar qualquer evolução, revisão ou manutenção neste repositório.

---

## 1. Completude do Projeto

Aplicação Web/Mobile de Gestão Financeira Pessoal e Familiar em **Português (Brasil)** (`R$ 1.234,56`, datas `DD/MM/AAAA`, percentuais `0,0%` e taxas `0,00%`), protegida por autenticação, construída em **Node.js 22 (ESM) + Express 4** e frontend em **Material Design 3 (`@material/web` + `Chart.js`)** empacotado com **esbuild** (sem Tailwind CSS), pronta para publicação na **Vercel**.

### 1.1 Estrutura do Repositório

- **Entrypoint Serverless / Local:**
  - `api/index.js` — Handler serverless para a Vercel (`export default createApp()`).
  - `server/dev.js` — Servidor HTTP local (`PORT || 3000`).
  - `server/config.js` — Leitura de ambiente (`AUTH_USERNAME`, `AUTH_PASSWORD_HASH`, `SESSION_SECRET`, `isProduction`, `appMode`, `sessionTtlMs`).
  - `server/auth.js` — Hash `scrypt` (`scrypt$16384$8$1$...`), comparação constante (`timingSafeEqual`) e sessão assinada HMAC-SHA256 (`base64url(payload).base64url(hmac)`).
  - `server/security.js` — `Helmet` (CSP estrita), HSTS, `Permissions-Policy`, `X-Robots-Tag`, rate limiters (global `300/min`, login `5` falhas/`15min`) e proteção CSRF (`checkOrigin` validando `Origin` ou `Referer` contra `Host`).
  - `server/app.js` — Factory `createApp(overrides)` que protege `/`, `/build/app.js` e rotas internas, servindo `/login`, `/assets/*`, `/api/health`, `/api/auth/*` e `/api/state`.
  - `server/db.js` e `sql/schema.sql` — Store PostgreSQL/Neon (`ofm_app_state`, JSONB isolado por `app_mode` com `version` e `updated_at`), com fallback transparente para `localStorage` quando não configurado.
- **Frontend — Núcleo Puro (testável em Node sem DOM):**
  - `client/app/schema.js` — Constantes (`RESPONSAVEIS`, `MESES`, `CATEGORIAS`, `CATEGORIAS_RECEITA` com `Salário - CLT - Líquido`, `Salário - PJ - Líquido` e `Vale Refeição / Alimentação (VR/VA)`, `FORMAS_PAGAMENTO` incluindo `Dinheiro` e `VR ou VA`, `DEFAULT_TETOS`, helpers de tipo/recorrência) e `createEmptyState()`.
  - `client/app/seed.js` — Dados fictícios de exemplo (`createSeed()`), **importado exclusivamente pela versão `test` e pelos testes**.
  - `client/app/format.js` — Formatação BRL (`formatBRL`), percentuais (`formatPct`), datas ISO sem erro de fuso (`formatDate`, `parseISODateParts`, `todayISO`, `defaultDateForFilters`, `formatYM`, `parseYMParts`), `monthName`, `formatMesAno`.
  - `client/app/calc.js` — Todas as fórmulas financeiras, separação Em Conta vs. Vale (VR/VA) vs. Mês Todo, regra anti-duplicidade, projeção de parcelas de crédito (`projetarDespesasCredito`, `getAvailableYears`), receitas/despesas recorrentes com `fimVigencia`, VP de dívidas, limites de cartão, evolução patrimonial, comparativo por pessoa, `avancarMesParcelas`, `registrarSnapshot`, `calcValorParcela`, `encerrarRecorrenciaEm`, `aplicarAporteInvestimento`, `aplicarAporteMeta`, `sortByDateDesc` e `matchBuscaEStatus`.
  - `client/app/storage.js` — Persistência em `localStorage`, filtros (`DEFAULT_FILTERS` iniciando no mês corrente) e `validateImport(obj)` com whitelist estrita anti-prototype pollution e migração de categorias legadas.
  - `client/app/form-helpers.js` — Helpers compartilhados de formulários (sincronia Tipo/Categoria, saldo dinâmico VR/VA, cálculo Valor Total ↔ Parcela, avisos contextuais).
  - `client/app/quick-add.js` — Builders puros (`buildQuickDespesa`, `buildQuickReceita`, `buildQuickLancamentoCartao`) e modais enxutos para o botão `+` flutuante (incluindo `status`, frequência fixa mensal e avisos contextuais para `Cartão de Crédito` e `VR ou VA`).
  - `client/app/onboarding.js` — Passo a passo `HELP_STEPS`, controle de primeiro uso (`shouldShowOnboarding` / `markOnboardingSeen`), tour guiado (`startOnboardingTour`) e sessão de ajuda (`openHelpDialog`).
- **Frontend — Interface Material Design 3:**
  - `client/app/material.js` — Imports dos web components `@material/web`.
  - `client/app/ui.js` — Criação segura de DOM (`h()`, sem `innerHTML`), `mdButton`, `iconButton`, `badge`, `progressBar`, `dataTable` (com `extraActions` por linha), `openForm` (foco automático, restauração de foco ao fechar, submissão com `Enter`, `setHint` contextual, validação de data/mês e `validate`), `confirmDialog` e `toast` (com suporte opcional a ação `Desfazer`).
  - `client/app/charts.js` — Gráficos `Chart.js` adaptados dinamicamente para Light/Dark Mode (incluindo barras horizontais `horizontal: true`).
  - `client/app/main.js` — Controlador `startApp({ mode, createDefaultState, dataKey, filtersKey })` (abas por hash, `rerender` sem sync, sincronização `GET/PUT /api/state` com status no topo, FAB de filtros `#fab-filter`, FAB `+` `#fab-quick-add`, Exportar/Importar JSON, Reset/Limpar, Ajuda/Onboarding, sessão periódica).
  - `client/app/entry.prod.js` / `client/app/entry.test.js` — Entrypoints separados para `client/build/app.prod.js` e `client/build/app.test.js`.
  - `client/app/tabs/{resumo,entradas,cartao,dividas,investimentos,planejamento,metas}.js` — As 7 abas do sistema.
  - `client/login.html` + `client/login/login.js` — Tela de login MD3 (com alternância de visibilidade de senha e feedback de carregamento, sem contador de caracteres).
  - `client/assets/styles.css` — Tokens MD3 claros (`#006A5E`) e escuros automáticos (`@media (prefers-color-scheme: dark)`), fontes locais `Roboto` e `Material Icons Outlined`.
- **Infraestrutura, Build e CI:**
  - `scripts/build.js` — Copia fontes `.woff2` e gera os 3 bundles via `esbuild` (`app.prod.js`, `app.test.js`, `login.js`).
  - `scripts/hash-password.js` — CLI para gerar hash `scrypt` de novas senhas.
  - `public/` — Somente ativos públicos não sensíveis (`robots.txt`, `icon.svg`, `manifest.webmanifest`).
  - `.github/workflows/ci.yml` + `sonar-project.properties` — Pipeline GitHub Actions (`pull_request` para `main` e `workflow_dispatch`) com SonarCloud comentado para ativação futura.
  - `vercel.json` + `.vercelignore` — Configuração de deploy seguro na Vercel.
  - `tests/` — Suítes unitárias (`auth`, `calc`, `db`, `features`, `format`, `onboarding`, `quick-add`, `storage`) e integração (`app.test.js`).

### 1.2 Versões `production` vs. `test`

- **`production` (padrão em `npm start` e Vercel Production):**
  - Serve `client/build/app.prod.js` em `/build/app.js`.
  - Inicia vazio (`createEmptyState()`), sem `seed.js` no bundle, usando chaves `ofm:data:v1` / `ofm:filters` e botão **Limpar Dados**.
- **`test` (`npm run start:test`, `APP_MODE=test` ou Vercel Preview):**
  - Serve `client/build/app.test.js` em `/build/app.js`.
  - Carrega `createSeed()`, exibe o selo **MODO TESTE — Dados fictícios**, usa chaves isoladas `ofm:test:data:v1` / `ofm:test:filters` e botão **Restaurar Exemplo**.

### 1.3 Regras de Negócio das 7 Abas

1. **Resumo:** 8 KPIs (`Renda Mês Todo`, `Salário / Em Conta`, `Saldo do Vale — VR/VA`, `Total Gastos`, `Saldo Líquido em Conta`, `Fatura Total Cartões`, `Saldo Devedor Dívidas`, `Patrimônio Investido`), 10 categorias com tetos editáveis inline (total padrão `R$ 10.900,00`, preservando foco ao editar; despesas em `VR ou VA` somam na categoria escolhida e exibem sub-nota do Vale), regra **anti-duplicidade** (despesas da Aba 2 com `Cartão de Crédito` não somam novamente no Resumo; entram via Aba 3/projeção), comparativo por pessoa (`Ana`, `Giovanni`, `Conjunto` com rateio proporcional baseado na renda em conta) e 3 gráficos (sendo *Gasto Real vs. Teto* em barras horizontais).
2. **Entradas e Gastos:** Receitas (separando `Em Conta` e `Cartão VR/VA`) e Despesas filtradas por `Mês`/`Ano`/`Visualização` (com opção *"Mostrar todos"* coerente com o ano, busca textual, filtro por status e por forma de pagamento com subtotal filtrado dinâmico, ordenadas por data decrescente), recorrência mensal com `fimVigencia` para Salários CLT/PJ, VA/VR e Despesas Fixas (com edição/encerramento preservando histórico), projeção de parcelas de crédito no mês, ação rápida de 1 clique (*Marcar como Pago/Recebido*), `Desfazer` ao excluir e aviso contextual para `Cartão de Crédito` e `VR ou VA`.
3. **Cartão de Crédito:** Limites e faturas (`Fatura Atual`, `Limite Comprometido`, `Limite Disponível`), lançamentos parcelados com cálculo automático entre Valor Total e Valor da Parcela, ordenados por data decrescente, consolidação por responsável e botão **Avançar Mês das Parcelas** (`Ativa` +1; `À Vista` ou parcela final → `Quitada`) com opção `Desfazer`.
4. **Dívidas Ativas:** Cálculo de Saldo Devedor por Valor Presente (`taxa == 0 ? parcela * restantes : parcela * (1 - (1 + taxa)^(-restantes)) / taxa`), ação rápida `+1 parcela paga` na linha e consolidação por responsável.
5. **Investimentos:** Rendimento bruto, rentabilidade, ação rápida `+ Aporte` na linha e `% da Carteira` calculado sempre sobre o patrimônio total de todos os ativos.
6. **Planejamento:** Provisões anuais (itens `Guardando` alimentam `Provisões e Reservas` no Resumo; `Total Já Reservado` exclui `Pago`; pagamento permite ajustar valor real, data e forma de pagamento antes de gerar despesa) e Assinaturas recorrentes (`Mensal`/`Anual`, com `categoria` e `formaPagamento` padronizados via `select`, totais considerando apenas `Ativa`).
7. **Metas e Patrimônio:** Metas com status automático (`Concluída`, `Atrasada`, `Em Andamento`), ação rápida de aporte na meta, consolidação por responsável, evolução patrimonial histórica ordenada e botão **Registrar Snapshot do Mês Atual**.

---

## 2. Agentes Especialistas do Projeto

Ao atuar em tarefas específicas, adote rigorosamente as diretrizes do especialista correspondente:

### 2.1 Agente Especialista em Desenvolvimento Node.js & Segurança
- **Escopo:** `server/*`, `api/*`, `scripts/*`, `client/app/{storage,ui,main}.js`.
- **Regras obrigatórias:**
  - Usar ESM puro (`import`/`export`), Node `>= 20` e APIs nativas (`node:crypto`, `node:path`, `node:fs`) antes de adicionar dependências.
  - **Credenciais e Sessão:** nunca armazenar senha em texto puro no código de produção; usar `hashPassword`/`verifyPassword` (`scrypt`) + `safeEqualStr` (`timingSafeEqual`). Cookies de sessão devem ser `HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` em produção e assinados via HMAC-SHA256 com `SESSION_SECRET` ≥ 32 chars (retornando `503` em produção se ausente).
  - **CSP e XSS:** nunca usar `innerHTML` com dados do usuário nem atributos `style=""` inline em HTML. Manter `script-src 'self'` estrito (sem `'unsafe-inline'` nem `'unsafe-eval'`) e `style-src-attr 'unsafe-inline'` apenas para o Shadow DOM do `@material/web`.
  - **Anti-CSRF e Sanitização:** validar `Origin`/`Referer` contra `Host` em `POST`, limitar body JSON (`10kb`), aplicar `Cache-Control: no-store` em HTMLs e endpoints `/api/auth/*`, e filtrar toda entrada externa via whitelist em `validateImport` bloqueando `__proto__`/`constructor`/`prototype`.
  - **Isolamento de Build:** garantir que `client/app/entry.prod.js` e seus imports transitivos **nunca** importem `client/app/seed.js`.

### 2.2 Agente Especialista em Testes & Qualidade (QA / CI)
- **Escopo:** `tests/**/*`, `.github/workflows/ci.yml`, `sonar-project.properties`, módulos puros em `client/app/`.
- **Regras obrigatórias:**
  - Toda regra de cálculo, formatação, validação ou builder deve ser escrita como função pura sem dependência de DOM (`document`/`window`) para ser testada diretamente em `node:test`.
  - Sempre executar `npm test` (que roda `npm run build` via `pretest` e executa `"tests/**/*.test.js"` — nunca rodar `node --test` sem o glob para não executar `entry.test.js`).
  - Validar valores financeiros com tolerância de `0.01`, cobrindo cenários de borda (estado vazio, divisão por zero, taxas `0%` vs `> 0%`, prototype pollution, rate limit `429`, `401`/`403`/`413`/`503` e ausência de `seed.js` em `app.prod.js`).
  - Manter `npm audit --omit=dev` livre de vulnerabilidades `high`/`critical`.
  - Na pipeline `.github/workflows/ci.yml`, preservar os gatilhos `pull_request` para `main` e `workflow_dispatch`; manter o job `sonarcloud` preparado e comentado até o usuário configurar `SONAR_TOKEN` e `sonar-project.properties`.

### 2.3 Agente Especialista em Arquitetura na Vercel
- **Escopo:** `vercel.json`, `.vercelignore`, `api/index.js`, `server/config.js`, `server/app.js`.
- **Regras obrigatórias:**
  - **Armadilha estática da Vercel:** a Vercel serve arquivos de `outputDirectory` antes dos `rewrites`. Portanto, `outputDirectory` deve permanecer `"public"` (contendo apenas `robots.txt`, `icon.svg`, `manifest.webmanifest`) e nunca conter `client/`, `server/` ou os HTMLs internos.
  - O código protegido do cliente deve continuar incluído via `functions["api/index.js"].includeFiles: "client/**"` e servido somente após autenticação pelas rotas do Express em `api/index.js`.
  - Em `server/config.js`, `VERCEL_ENV === 'preview'` ativa automaticamente `appMode = 'test'`, enquanto `Production` mantém `appMode = 'production'` (sobrescrevível por `APP_MODE`).
  - **Limitações Serverless:** o sistema de arquivos é efêmero e `express-rate-limit` em memória atua por instância. Sempre recomendar a configuração de `SESSION_SECRET` + `AUTH_PASSWORD_HASH` nas Environment Variables da Vercel e regra de Rate Limiting no **Vercel Firewall** para `/api/auth/login`.

### 2.4 Agente Especialista em Modelagem de Banco & Evolução de Persistência
- **Escopo:** evolução futura de `localStorage` para persistência em nuvem compatível com Vercel.
- **Diagnóstico atual:** o estado completo (`version: 1`) reside em `localStorage` por dispositivo e sincroniza automaticamente com **PostgreSQL (Neon)** quando `POSTGRES_URL` / `DATABASE_URL` está configurada (`server/db.js`, tabela `ofm_app_state` em `sql/schema.sql`, rotas `GET/PUT /api/state`). SQLite em arquivo local **não persiste** em funções serverless da Vercel.
- **Estratégia em 2 fases:**
  - **Fase 1 — State Store Cloud (Implementada):** conectada a **Neon (PostgreSQL)** (`POSTGRES_URL` / `DATABASE_URL`) expondo `GET /api/state` e `PUT /api/state` autenticados, reutilizando `validateImport` como validador de schema e isolando registros por `app_mode` (`production` vs `test`), com fallback automático para `localStorage` quando não houver banco configurado.
  - **Fase 2 — Modelo Relacional Normalizado (SQL):** ao evoluir para CRUD por registro e auditoria multiusuário, modelar em PostgreSQL (Neon) ou libSQL (Turso) com as seguintes entidades e tipos:
    - `profiles`: `id` (`Ana`, `Giovanni`, `Conjunto`), `display_name`.
    - `category_budgets`: `(app_mode, category)` PK, `limit_amount NUMERIC(14,2) NOT NULL`.
    - `incomes` (`receitas`): `id`, `app_mode`, `profile_id`, `occurred_on DATE`, `description VARCHAR(200)`, `category`, `amount NUMERIC(14,2)`, `status`, `ref_month SMALLINT`, `ref_year SMALLINT`.
    - `expenses` (`despesas`): `id`, `app_mode`, `profile_id`, `occurred_on DATE`, `description VARCHAR(200)`, `category`, `payment_method`, `amount NUMERIC(14,2)`, `status`, `ref_month SMALLINT`, `ref_year SMALLINT`.
    - `credit_cards` (`cartoes`): `id`, `app_mode`, `name`, `total_limit NUMERIC(14,2)`, `closing_day SMALLINT`, `due_day SMALLINT`, `profile_id`.
    - `card_transactions` (`lancamentos`): `id`, `app_mode`, `card_id` FK (`ON DELETE RESTRICT`), `purchase_date DATE`, `description`, `category`, `current_installment SMALLINT`, `total_installments SMALLINT`, `installment_amount NUMERIC(14,2)`, `status`, `profile_id`.
    - `debts` (`dividas`): `id`, `app_mode`, `creditor`, `debt_type`, `original_amount NUMERIC(14,2)`, `monthly_rate NUMERIC(9,6)`, `installment_amount NUMERIC(14,2)`, `total_installments INT`, `paid_installments INT`, `status`, `profile_id`.
    - `investments` (`investimentos`): `id`, `app_mode`, `asset_name`, `asset_class`, `institution`, `invested_amount NUMERIC(14,2)`, `current_balance NUMERIC(14,2)`, `goal_note`, `profile_id`.
    - `annual_provisions` (`provisoes`): `id`, `app_mode`, `description`, `expected_month SMALLINT`, `annual_amount NUMERIC(14,2)`, `reserved_amount NUMERIC(14,2)`, `status`, `profile_id`.
    - `subscriptions` (`assinaturas`): `id`, `app_mode`, `service_name`, `category`, `billing_cycle`, `amount NUMERIC(14,2)`, `payment_method`, `billing_day SMALLINT`, `status`, `profile_id`.
    - `goals` (`metas`): `id`, `app_mode`, `title`, `target_ym CHAR(7)`, `target_amount NUMERIC(14,2)`, `saved_amount NUMERIC(14,2)`, `profile_id`.
    - `net_worth_snapshots` (`patrimonio`): `id`, `app_mode`, `period_ym CHAR(7)` (`UNIQUE(app_mode, period_ym)`), `invested_total NUMERIC(14,2)`, `debts_total NUMERIC(14,2)`, `notes`.
  - **Convenções obrigatórias de modelagem:** sempre usar `NUMERIC(14,2)` para valores monetários (nunca `FLOAT`/`REAL`), `NUMERIC(9,6)` para taxas decimais (`0,85%` = `0.0085`), `CHECK` constraints equivalentes aos enums de `client/app/schema.js`, e índices compostos em `(app_mode, ref_year, ref_month, profile_id)`.
