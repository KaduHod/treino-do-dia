import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  FEATURES,
  assertFeatureEnabled,
  assertLegacyWritesAllowed,
  isFeatureEnabled,
  legacyWriteGuard,
  legacyWritesAllowed,
} from '../lib/features.js';

const ENABLED = Object.freeze({ multiSessionWorkouts: true });
const DISABLED = Object.freeze({ multiSessionWorkouts: false });

test('multiSessionWorkouts está ativo após a transição 5A.2.2B', () => {
  assert.equal(FEATURES.multiSessionWorkouts, true);
  assert.equal(isFeatureEnabled('multiSessionWorkouts'), true);
});

test('flag desconhecido nunca fica ativo por acidente', () => {
  assert.equal(isFeatureEnabled('featureInexistente'), false);
});

test('assertFeatureEnabled aceita o flag ativo e lança FEATURE_DISABLED quando inativo', () => {
  assert.doesNotThrow(() => assertFeatureEnabled('multiSessionWorkouts'));
  assert.throws(
    () => assertFeatureEnabled('multiSessionWorkouts', DISABLED),
    (error) => error.status === 503 && error.code === 'FEATURE_DISABLED',
  );
});

test('escrita legada é permitida só com o modelo multi-sessão desligado', () => {
  assert.equal(legacyWritesAllowed(DISABLED), true);
  assert.doesNotThrow(() => assertLegacyWritesAllowed(DISABLED));

  assert.equal(legacyWritesAllowed(ENABLED), false);
  assert.throws(
    () => assertLegacyWritesAllowed(ENABLED),
    (error) => error.status === 409 && error.code === 'LEGACY_WRITE_DISABLED',
  );
});

test('legacyWriteGuard responde 409 sem chamar next quando o flag está ativo', () => {
  const middleware = legacyWriteGuard(() => ENABLED);

  let nextCalled = false;
  const blocked = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    type() {
      return this;
    },
    send(body) {
      this.body = body;
      return this;
    },
  };

  middleware({}, blocked, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(blocked.statusCode, 409);
  assert.match(String(blocked.body), /desativada/);

  const allowed = legacyWriteGuard(() => DISABLED);
  let allowedNext = false;
  allowed({}, {}, () => {
    allowedNext = true;
  });
  assert.equal(allowedNext, true);
});
