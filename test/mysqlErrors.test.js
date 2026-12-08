import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AppError } from '../lib/errors.js';
import { isDuplicateKey, isLockConflict, translateWriteError } from '../lib/mysqlErrors.js';

test('classifica duplicidade e conflitos de lock do MySQL', () => {
  assert.equal(isDuplicateKey({ errno: 1062 }), true);
  assert.equal(isDuplicateKey({ code: 'ER_DUP_ENTRY' }), true);
  assert.equal(isDuplicateKey({ errno: 1063 }), false);
  assert.equal(isDuplicateKey(null), false);

  for (const errno of [1205, 1213]) {
    assert.equal(isLockConflict({ errno }), true);
  }
  assert.equal(isLockConflict({ code: 'ER_LOCK_WAIT_TIMEOUT' }), true);
  assert.equal(isLockConflict({ code: 'ER_LOCK_DEADLOCK' }), true);
  assert.equal(isLockConflict(new Error('outro')), false);
  assert.equal(isLockConflict(null), false);
});

test('traduz conflitos em AppError estável e nunca remapeia AppError', () => {
  const duplicate = translateWriteError(
    { errno: 1062 },
    { duplicateMessage: 'Já existe uma entrada nessa posição.' },
  );
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.code, 'CONFLICT');
  assert.equal(duplicate.message, 'Já existe uma entrada nessa posição.');

  const deadlock = translateWriteError({ errno: 1213 });
  assert.equal(deadlock.status, 409);
  assert.equal(deadlock.code, 'CONCURRENCY_CONFLICT');
  assert.deepEqual(deadlock.details, { errno: 1213 });

  const timeout = translateWriteError({ errno: 1205 });
  assert.equal(timeout.code, 'CONCURRENCY_CONFLICT');

  const appError = new AppError(400, 'VALIDATION_ERROR', 'inválido');
  assert.equal(translateWriteError(appError), null);
  assert.equal(translateWriteError(new Error('desconhecido')), null);
  assert.equal(translateWriteError(null), null);
});
