import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { addEntry, removeEntry, updateEntry } from '../services/workoutStore.js';

const ENABLED = Object.freeze({ multiSessionWorkouts: true });
const isLegacyDisabled = (error) =>
  error instanceof Error && error.status === 409 && error.code === 'LEGACY_WRITE_DISABLED';

test('workoutStore recusa toda escrita legada quando o modelo multi-sessão está ativo', () => {
  // As guardas são síncronas: nenhuma conexão MySQL é aberta.
  assert.throws(
    () => addEntry('2026-12-06', { exerciseId: 1 }, { features: ENABLED }),
    isLegacyDisabled,
  );
  assert.throws(
    () => updateEntry('2026-12-06', 1, { reps: '3x12' }, { features: ENABLED }),
    isLegacyDisabled,
  );
  assert.throws(() => removeEntry('2026-12-06', 1, { features: ENABLED }), isLegacyDisabled);
});

test('importador legado falha antes de abrir conexão quando o flag está ativo', async () => {
  const source = await readFile(new URL('../scripts/import-workouts.js', import.meta.url), 'utf8');
  const guardIndex = source.indexOf('assertLegacyWritesAllowed(features)');
  const connectionIndex = source.indexOf('getPool().getConnection()');

  assert.ok(guardIndex > 0, 'importador deve chamar assertLegacyWritesAllowed');
  assert.ok(connectionIndex > 0, 'importador usa o pool compartilhado');
  assert.ok(guardIndex < connectionIndex, 'a guarda deve vir antes de abrir conexão');
});

test('server.js monta os caminhos de escrita de forma mutuamente exclusiva', async () => {
  const source = await readFile(new URL('../server.js', import.meta.url), 'utf8');

  assert.match(
    source,
    /if \(isFeatureEnabled\('multiSessionWorkouts'\)\) \{[\s\S]*?app\.use\('\/api', sessionsRouter\);[\s\S]*?\} else \{[\s\S]*?app\.use\('\/workouts', workoutsRouter\);/,
  );
  assert.equal(source.match(/app\.use\('\/workouts', workoutsRouter\)/g).length, 1);
  assert.equal(source.match(/app\.use\('\/api', sessionsRouter\)/g).length, 1);
});
