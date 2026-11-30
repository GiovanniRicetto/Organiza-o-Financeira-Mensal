import { neon } from '@neondatabase/serverless';

const VALID_MODES = new Set(['production', 'test']);

/**
 * Cria a camada de persistência em PostgreSQL (Vercel Storage / Neon).
 * Quando não há URL configurada, opera em modo desabilitado (fallback localStorage).
 */
export function createDbStore({ connectionString = '', sqlClient = null } = {}) {
  const configured = Boolean(sqlClient || (typeof connectionString === 'string' && connectionString.trim()));
  let sql = sqlClient;
  let schemaReadyPromise = null;

  function getSql() {
    if (!sql && configured) {
      sql = neon(connectionString.trim());
    }
    return sql;
  }

  async function ensureSchema() {
    const client = getSql();
    if (!client) return;
    if (!schemaReadyPromise) {
      schemaReadyPromise = client`
        CREATE TABLE IF NOT EXISTS ofm_app_state (
          app_mode VARCHAR(16) PRIMARY KEY CHECK (app_mode IN ('production', 'test')),
          state_json JSONB NOT NULL,
          version INTEGER NOT NULL DEFAULT 1,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `.catch((err) => {
        schemaReadyPromise = null;
        throw err;
      });
    }
    await schemaReadyPromise;
  }

  function assertValidMode(appMode) {
    if (!VALID_MODES.has(appMode)) {
      throw new Error(`appMode inválido: ${appMode}`);
    }
  }

  return {
    isConfigured() {
      return configured;
    },

    async getState(appMode) {
      if (!configured) return null;
      assertValidMode(appMode);
      await ensureSchema();
      const client = getSql();
      const rows = await client`
        SELECT state_json, version, updated_at
        FROM ofm_app_state
        WHERE app_mode = ${appMode}
        LIMIT 1
      `;
      if (!rows || rows.length === 0) {
        return null;
      }
      const row = rows[0];
      const parsedState =
        typeof row.state_json === 'string' ? JSON.parse(row.state_json) : row.state_json;
      return {
        state: parsedState,
        version: Number(row.version) || 1,
        updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null
      };
    },

    async saveState(appMode, state, { expectedVersion = null } = {}) {
      if (!configured) {
        throw new Error('Banco de dados não configurado');
      }
      assertValidMode(appMode);
      await ensureSchema();
      const client = getSql();
      const payload = JSON.stringify(state);

      if (expectedVersion !== null && expectedVersion !== undefined) {
        if (!Number.isInteger(expectedVersion) || expectedVersion < 0) {
          throw new Error(`expectedVersion inválido: ${expectedVersion}`);
        }
        let rows;
        if (expectedVersion === 0) {
          rows = await client`
            INSERT INTO ofm_app_state (app_mode, state_json, version, updated_at)
            VALUES (${appMode}, ${payload}::jsonb, 1, NOW())
            ON CONFLICT (app_mode) DO NOTHING
            RETURNING version, updated_at
          `;
        } else {
          rows = await client`
            UPDATE ofm_app_state
            SET state_json = ${payload}::jsonb,
                version = ofm_app_state.version + 1,
                updated_at = NOW()
            WHERE app_mode = ${appMode}
              AND version = ${expectedVersion}
            RETURNING version, updated_at
          `;
        }
        if (!rows || rows.length === 0) {
          const current = await this.getState(appMode);
          return {
            ok: false,
            conflict: true,
            current
          };
        }
        const row = rows[0] || {};
        return {
          ok: true,
          version: Number(row.version) || 1,
          updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString()
        };
      }

      const rows = await client`
        INSERT INTO ofm_app_state (app_mode, state_json, version, updated_at)
        VALUES (${appMode}, ${payload}::jsonb, 1, NOW())
        ON CONFLICT (app_mode) DO UPDATE
        SET state_json = EXCLUDED.state_json,
            version = ofm_app_state.version + 1,
            updated_at = NOW()
        RETURNING version, updated_at
      `;
      const row = rows?.[0] || {};
      return {
        ok: true,
        version: Number(row.version) || 1,
        updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString()
      };
    }
  };
}
