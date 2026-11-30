import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDbStore } from '../../server/db.js';
import { createEmptyState } from '../../client/app/schema.js';

function createMockSql() {
  const rows = new Map();
  let schemaCreated = 0;

  const sql = async (strings, ...values) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim();

    if (query.startsWith('CREATE TABLE IF NOT EXISTS ofm_app_state')) {
      schemaCreated += 1;
      return [];
    }

    if (query.startsWith('SELECT state_json, version, updated_at FROM ofm_app_state')) {
      const mode = values[0];
      const existing = rows.get(mode);
      return existing ? [existing] : [];
    }

    if (query.startsWith('INSERT INTO ofm_app_state') && query.includes('ON CONFLICT (app_mode) DO NOTHING')) {
      const [mode, payload] = values;
      if (rows.has(mode)) {
        return [];
      }
      const now = new Date('2026-11-30T02:00:00.000Z');
      rows.set(mode, { state_json: JSON.parse(payload), version: 1, updated_at: now });
      return [{ version: 1, updated_at: now }];
    }

    if (query.startsWith('UPDATE ofm_app_state')) {
      const [payload, mode, expectedVersion] = values;
      const prev = rows.get(mode);
      if (!prev || prev.version !== expectedVersion) {
        return [];
      }
      const nextVersion = prev.version + 1;
      const now = new Date('2026-11-30T02:00:00.000Z');
      rows.set(mode, { state_json: JSON.parse(payload), version: nextVersion, updated_at: now });
      return [{ version: nextVersion, updated_at: now }];
    }

    if (query.startsWith('INSERT INTO ofm_app_state')) {
      const [mode, payload] = values;
      const prev = rows.get(mode);
      const nextVersion = prev ? prev.version + 1 : 1;
      const now = new Date('2026-11-30T02:00:00.000Z');
      const record = {
        state_json: JSON.parse(payload),
        version: nextVersion,
        updated_at: now
      };
      rows.set(mode, record);
      return [{ version: nextVersion, updated_at: now }];
    }

    throw new Error(`Query inesperada no mock: ${query}`);
  };

  sql.getSchemaCreatedCount = () => schemaCreated;
  return sql;
}

describe('db.js', () => {
  it('opera em modo desabilitado (fallback local) quando não há URL', async () => {
    const db = createDbStore({ connectionString: '' });
    assert.equal(db.isConfigured(), false);
    assert.equal(await db.getState('production'), null);
    await assert.rejects(() => db.saveState('production', createEmptyState()));
  });

  it('cria schema uma vez, persiste JSONB isolado por appMode e incrementa version', async () => {
    const mockSql = createMockSql();
    const db = createDbStore({ sqlClient: mockSql });
    assert.equal(db.isConfigured(), true);

    assert.equal(await db.getState('production'), null);
    assert.equal(mockSql.getSchemaCreatedCount(), 1);

    const prodState = createEmptyState();
    prodState.tetos.Moradia = 3000;
    const saved1 = await db.saveState('production', prodState);
    assert.equal(saved1.ok, true);
    assert.equal(saved1.version, 1);

    const saved2 = await db.saveState('production', prodState);
    assert.equal(saved2.version, 2);

    // Schema deve ser inicializado uma única vez por instância
    assert.equal(mockSql.getSchemaCreatedCount(), 1);

    // Isolamento entre production e test
    assert.equal(await db.getState('test'), null);

    const loaded = await db.getState('production');
    assert.equal(loaded.version, 2);
    assert.equal(loaded.state.tetos.Moradia, 3000);

    // Optimistic locking: expectedVersion correta avança para 3; desatualizada retorna conflito
    const okLock = await db.saveState('production', prodState, { expectedVersion: 2 });
    assert.equal(okLock.ok, true);
    assert.equal(okLock.version, 3);

    const conflictLock = await db.saveState('production', prodState, { expectedVersion: 2 });
    assert.equal(conflictLock.ok, false);
    assert.equal(conflictLock.conflict, true);
    assert.equal(conflictLock.current.version, 3);
  });

  it('rejeita appMode inválido para evitar acesso indevido', async () => {
    const db = createDbStore({ sqlClient: createMockSql() });
    await assert.rejects(() => db.getState('invalid_mode'));
    await assert.rejects(() => db.saveState('invalid_mode', createEmptyState()));
  });
});
