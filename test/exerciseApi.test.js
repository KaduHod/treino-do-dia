import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clearCache, getExercise } from '../services/exerciseApi.js';

test('getExercise classifica resposta 200 com id 0 como 404 (API real)', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ data: { id: 0, name: '', description: '' }, status: 'success' }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );

  try {
    clearCache();
    await assert.rejects(
      () => getExercise(99999999),
      (error) => error?.status === 404 && /não encontrado/i.test(error.message),
    );
  } finally {
    globalThis.fetch = originalFetch;
    clearCache();
  }
});
