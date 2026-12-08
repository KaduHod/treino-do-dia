import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { CONNECTION_OPTIONS } from '../services/db.js';

/**
 * Teste unitário de configuração: garante que todo cliente MySQL do app lê e
 * grava TIMESTAMP como UTC, independente do TZ do host/container.
 * (A verificação real do servidor é feita por leitura de
 * `@@session.time_zone`/`@@global.time_zone`; ver HANDOFF §1.6.)
 */
test('pool do aplicativo força UTC e dateStrings', () => {
  assert.equal(CONNECTION_OPTIONS.timezone, 'Z');
  assert.equal(CONNECTION_OPTIONS.dateStrings, true);
  assert.equal(CONNECTION_OPTIONS.charset, 'utf8mb4');
  assert.equal(Object.isFrozen(CONNECTION_OPTIONS), true);
});

test('runner de migrations usa o mesmo fuso/dateStrings do pool', async () => {
  const source = await readFile(new URL('../scripts/migrations.js', import.meta.url), 'utf8');
  assert.match(source, /timezone: 'Z'/);
  assert.match(source, /dateStrings: true/);
});

