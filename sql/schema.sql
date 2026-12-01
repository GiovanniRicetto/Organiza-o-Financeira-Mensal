-- ============================================================================
-- Organização Financeira Mensal — Schema PostgreSQL (Vercel Postgres / Neon)
-- ============================================================================

-- Fase 1 (Ativa): State Store JSONB versionado com isolamento por app_mode
CREATE TABLE IF NOT EXISTS ofm_app_state (
  app_mode VARCHAR(16) PRIMARY KEY CHECK (app_mode IN ('production', 'test')),
  state_json JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Fase 2 (Referência para evolução relacional normalizada / auditoria)
-- ============================================================================
/*
CREATE TABLE IF NOT EXISTS profiles (
  id VARCHAR(20) PRIMARY KEY CHECK (id IN ('Ana', 'Giovanni', 'Conjunto')),
  display_name VARCHAR(60) NOT NULL
);

CREATE TABLE IF NOT EXISTS category_budgets (
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  category VARCHAR(60) NOT NULL,
  limit_amount NUMERIC(14, 2) NOT NULL CHECK (limit_amount >= 0),
  PRIMARY KEY (app_mode, category)
);

CREATE TABLE IF NOT EXISTS incomes (
  id VARCHAR(40) PRIMARY KEY,
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  profile_id VARCHAR(20) NOT NULL REFERENCES profiles(id),
  occurred_on DATE NOT NULL,
  description VARCHAR(200) NOT NULL,
  category VARCHAR(60) NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  status VARCHAR(20) NOT NULL CHECK (status IN ('Recebido', 'Pendente')),
  ref_month SMALLINT NOT NULL CHECK (ref_month BETWEEN 1 AND 12),
  ref_year SMALLINT NOT NULL CHECK (ref_year BETWEEN 1900 AND 2100)
);

CREATE TABLE IF NOT EXISTS expenses (
  id VARCHAR(40) PRIMARY KEY,
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  profile_id VARCHAR(20) NOT NULL REFERENCES profiles(id),
  occurred_on DATE NOT NULL,
  description VARCHAR(200) NOT NULL,
  category VARCHAR(60) NOT NULL,
  payment_method VARCHAR(30) NOT NULL CHECK (payment_method IN ('Boleto', 'Cartão de Crédito', 'Débito', 'Dinheiro', 'PIX', 'VR ou VA')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  status VARCHAR(20) NOT NULL CHECK (status IN ('Pago', 'Pendente', 'Atrasado')),
  ref_month SMALLINT NOT NULL CHECK (ref_month BETWEEN 1 AND 12),
  ref_year SMALLINT NOT NULL CHECK (ref_year BETWEEN 1900 AND 2100)
);

CREATE TABLE IF NOT EXISTS credit_cards (
  id VARCHAR(40) PRIMARY KEY,
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  name VARCHAR(200) NOT NULL,
  total_limit NUMERIC(14, 2) NOT NULL CHECK (total_limit >= 0),
  closing_day SMALLINT NOT NULL CHECK (closing_day BETWEEN 1 AND 31),
  due_day SMALLINT NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  profile_id VARCHAR(20) NOT NULL REFERENCES profiles(id)
);

CREATE TABLE IF NOT EXISTS card_transactions (
  id VARCHAR(40) PRIMARY KEY,
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  card_id VARCHAR(40) NOT NULL REFERENCES credit_cards(id) ON DELETE RESTRICT,
  purchase_date DATE NOT NULL,
  description VARCHAR(200) NOT NULL,
  category VARCHAR(60) NOT NULL,
  current_installment SMALLINT NOT NULL CHECK (current_installment >= 1),
  total_installments SMALLINT NOT NULL CHECK (total_installments >= current_installment),
  installment_amount NUMERIC(14, 2) NOT NULL CHECK (installment_amount >= 0),
  status VARCHAR(20) NOT NULL CHECK (status IN ('Ativa', 'À Vista', 'Quitada')),
  profile_id VARCHAR(20) NOT NULL REFERENCES profiles(id)
);

CREATE TABLE IF NOT EXISTS debts (
  id VARCHAR(40) PRIMARY KEY,
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  creditor VARCHAR(200) NOT NULL,
  debt_type VARCHAR(200) NOT NULL,
  original_amount NUMERIC(14, 2) NOT NULL CHECK (original_amount >= 0),
  monthly_rate NUMERIC(9, 6) NOT NULL CHECK (monthly_rate >= 0),
  installment_amount NUMERIC(14, 2) NOT NULL CHECK (installment_amount >= 0),
  total_installments INTEGER NOT NULL CHECK (total_installments >= 1),
  paid_installments INTEGER NOT NULL CHECK (paid_installments BETWEEN 0 AND total_installments),
  status VARCHAR(20) NOT NULL CHECK (status IN ('Em dia', 'Atrasada', 'Quitada')),
  profile_id VARCHAR(20) NOT NULL REFERENCES profiles(id)
);

CREATE TABLE IF NOT EXISTS investments (
  id VARCHAR(40) PRIMARY KEY,
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  asset_name VARCHAR(200) NOT NULL,
  asset_class VARCHAR(60) NOT NULL,
  institution VARCHAR(200) NOT NULL,
  invested_amount NUMERIC(14, 2) NOT NULL CHECK (invested_amount >= 0),
  current_balance NUMERIC(14, 2) NOT NULL CHECK (current_balance >= 0),
  goal_note VARCHAR(200),
  profile_id VARCHAR(20) NOT NULL REFERENCES profiles(id)
);

CREATE TABLE IF NOT EXISTS annual_provisions (
  id VARCHAR(40) PRIMARY KEY,
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  description VARCHAR(200) NOT NULL,
  expected_month SMALLINT NOT NULL CHECK (expected_month BETWEEN 1 AND 12),
  annual_amount NUMERIC(14, 2) NOT NULL CHECK (annual_amount >= 0),
  reserved_amount NUMERIC(14, 2) NOT NULL CHECK (reserved_amount >= 0),
  status VARCHAR(20) NOT NULL CHECK (status IN ('Guardando', 'Completo', 'Pago')),
  profile_id VARCHAR(20) NOT NULL REFERENCES profiles(id)
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id VARCHAR(40) PRIMARY KEY,
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  service_name VARCHAR(200) NOT NULL,
  category VARCHAR(200) NOT NULL,
  billing_cycle VARCHAR(20) NOT NULL CHECK (billing_cycle IN ('Mensal', 'Anual')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  payment_method VARCHAR(200) NOT NULL,
  billing_day SMALLINT NOT NULL CHECK (billing_day BETWEEN 1 AND 31),
  status VARCHAR(20) NOT NULL CHECK (status IN ('Ativa', 'Pausada', 'Cancelar')),
  profile_id VARCHAR(20) NOT NULL REFERENCES profiles(id)
);

CREATE TABLE IF NOT EXISTS goals (
  id VARCHAR(40) PRIMARY KEY,
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  title VARCHAR(200) NOT NULL,
  target_ym CHAR(7) NOT NULL,
  target_amount NUMERIC(14, 2) NOT NULL CHECK (target_amount >= 0),
  saved_amount NUMERIC(14, 2) NOT NULL CHECK (saved_amount >= 0),
  profile_id VARCHAR(20) NOT NULL REFERENCES profiles(id)
);

CREATE TABLE IF NOT EXISTS net_worth_snapshots (
  id VARCHAR(40) PRIMARY KEY,
  app_mode VARCHAR(16) NOT NULL CHECK (app_mode IN ('production', 'test')),
  period_ym CHAR(7) NOT NULL,
  invested_total NUMERIC(14, 2) NOT NULL CHECK (invested_total >= 0),
  debts_total NUMERIC(14, 2) NOT NULL CHECK (debts_total >= 0),
  notes VARCHAR(200),
  UNIQUE (app_mode, period_ym)
);
*/
