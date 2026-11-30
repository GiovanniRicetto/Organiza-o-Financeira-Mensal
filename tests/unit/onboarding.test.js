import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HELP_STEPS,
  shouldShowOnboarding,
  markOnboardingSeen
} from '../../client/app/onboarding.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
}

describe('onboarding.js', () => {
  it('HELP_STEPS cobre o passo a passo completo com abas válidas', () => {
    const validTabs = new Set([
      'resumo',
      'entradas',
      'cartao',
      'dividas',
      'investimentos',
      'planejamento',
      'metas'
    ]);
    assert.equal(HELP_STEPS.length, 7);
    for (const step of HELP_STEPS) {
      assert.ok(step.id);
      assert.ok(validTabs.has(step.tab));
      assert.ok(step.icon);
      assert.ok(step.title.length > 0);
      assert.ok(step.summary.length > 0);
      assert.ok(step.detail.length > 0);
    }
  });

  it('controla exibição única do compass de primeiro uso por chave', () => {
    const storage = createMemoryStorage();
    assert.equal(shouldShowOnboarding(storage, 'ofm:data:v1:onboarding'), true);

    markOnboardingSeen(storage, 'ofm:data:v1:onboarding');
    assert.equal(shouldShowOnboarding(storage, 'ofm:data:v1:onboarding'), false);
    assert.equal(shouldShowOnboarding(storage, 'ofm:test:data:v1:onboarding'), true);
  });
});
