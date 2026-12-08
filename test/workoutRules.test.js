import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  LIMITS,
  SMALLINT_UNSIGNED_MAX,
  assertExecutionStatusSupported,
  assertStatusTransition,
  canTransitionStatus,
  deriveCompletion,
  ensureGeneratedNumber,
  exerciseSnapshotName,
  isCompletedSet,
  mergeRepsRange,
  normalizeActualReps,
  normalizeCompleted,
  normalizeRepsRange,
  normalizeSessionName,
  normalizeSetNotes,
  normalizeSetNumber,
  normalizeWeightKg,
  normalizeWorkoutDate,
  parsePositiveInt,
} from '../lib/workoutRules.js';

function isAppError(status, code) {
  return (error) => error.status === status && (code ? error.code === code : true);
}

test('parsePositiveInt aceita inteiros válidos e rejeita o resto', () => {
  assert.equal(parsePositiveInt('12'), 12);
  assert.equal(parsePositiveInt(3, { field: 'setId' }), 3);
  for (const bad of ['0', '-1', '1.5', 'abc', '', null, undefined]) {
    assert.throws(() => parsePositiveInt(bad), isAppError(400, 'VALIDATION_ERROR'));
  }
});

test('normalizeWorkoutDate exige YYYY-MM-DD válido', () => {
  assert.equal(normalizeWorkoutDate('2026-12-06'), '2026-12-06');
  for (const bad of ['06/12/2026', '2026-13-01', '', null]) {
    assert.throws(() => normalizeWorkoutDate(bad), isAppError(400));
  }
});

test('normalizeRepsRange trata exato, faixa e ausência', () => {
  assert.deepEqual(normalizeRepsRange({ reps: 12 }), { min: 12, max: 12 });
  assert.deepEqual(normalizeRepsRange({ min: 8, max: 10 }), { min: 8, max: 10 });
  assert.deepEqual(normalizeRepsRange({ min: 10 }), { min: 10, max: 10 });
  assert.deepEqual(normalizeRepsRange({}), { min: null, max: null });
});

test('normalizeRepsRange rejeita faixa incoerente e obrigatório ausente', () => {
  assert.throws(() => normalizeRepsRange({ min: 12, max: 8 }), isAppError(400));
  assert.throws(() => normalizeRepsRange({ min: 0, max: 5 }), isAppError(400));
  assert.throws(() => normalizeRepsRange({ min: 'abc' }), isAppError(400));
  assert.throws(() => normalizeRepsRange({}, { required: true }), isAppError(400));
});

test('normalizeWeightKg distingue NULL (desconhecido) de 0 (peso corporal)', () => {
  assert.equal(normalizeWeightKg(null), null);
  assert.equal(normalizeWeightKg(''), null);
  assert.equal(normalizeWeightKg(0), 0);
  assert.equal(normalizeWeightKg('12,5'), 12.5);
  assert.throws(() => normalizeWeightKg(-1), isAppError(400));
  assert.throws(() => normalizeWeightKg(1001), isAppError(400));
});

test('normalizeActualReps aceita 0 e NULL, rejeita negativos', () => {
  assert.equal(normalizeActualReps(0), 0);
  assert.equal(normalizeActualReps(null), null);
  assert.throws(() => normalizeActualReps(-3), isAppError(400));
});

test('normalizeCompleted entende booleanos e strings', () => {
  assert.equal(normalizeCompleted(true), true);
  assert.equal(normalizeCompleted('sim'), true);
  assert.equal(normalizeCompleted('1'), true);
  assert.equal(normalizeCompleted(0), false);
  assert.equal(normalizeCompleted(null), false);
  assert.throws(() => normalizeCompleted('talvez'), isAppError(400));
});

test('normalizeSessionName/SetNotes respeitam limites', () => {
  assert.equal(normalizeSessionName(null), '');
  assert.equal(normalizeSessionName('  Treino A  '), 'Treino A');
  assert.throws(() => normalizeSessionName('x'.repeat(121)), isAppError(400));
  assert.throws(() => normalizeSetNotes('x'.repeat(256)), isAppError(400));
});

test('máquina de estados de status', () => {
  assert.equal(canTransitionStatus('planned', 'in_progress'), true);
  assert.equal(canTransitionStatus('planned', 'planned'), true);
  assert.equal(canTransitionStatus('planned', 'finished'), false);
  assert.equal(canTransitionStatus('finished', 'in_progress'), false);
  assert.throws(() => assertStatusTransition('planned', 'finished'), isAppError(422, 'BUSINESS_RULE_VIOLATION'));
});

test('deriveCompletion deriva conclusão de séries concluídas e não concluídas', () => {
  const empty = deriveCompletion([]);
  assert.deepEqual(empty, {
    totalSets: 0,
    completedSets: 0,
    allCompleted: false,
    actualReps: 0,
    volumeKg: 0,
  });

  const partial = deriveCompletion([
    { completed: true, actualReps: 10, actualWeightKg: 20 },
    { completed: false, actualReps: 8, actualWeightKg: 20 },
  ]);
  assert.equal(partial.totalSets, 2);
  assert.equal(partial.completedSets, 1);
  assert.equal(partial.allCompleted, false);
  // Métricas de desempenho REALIZADO contam apenas séries concluídas.
  assert.equal(partial.actualReps, 10);
  assert.equal(partial.volumeKg, 200);

  const allIncomplete = deriveCompletion([
    { completed: false, actualReps: 12, actualWeightKg: 50 },
    { completed: 0, actual_reps: 10, actual_weight_kg: 50 },
  ]);
  assert.equal(allIncomplete.completedSets, 0);
  assert.equal(allIncomplete.actualReps, 0);
  assert.equal(allIncomplete.volumeKg, 0);

  // Linhas cruas do MySQL trazem completed 0/1.
  const rawRows = deriveCompletion([
    { completed: 1, actual_reps: 9, actual_weight_kg: '10.00' },
    { completed: 0, actual_reps: 9, actual_weight_kg: '10.00' },
  ]);
  assert.equal(rawRows.completedSets, 1);
  assert.equal(rawRows.actualReps, 9);
  assert.equal(rawRows.volumeKg, 90);

  const bodyweight = deriveCompletion([
    { completed: true, actualReps: 15, actualWeightKg: 0 },
    { completed: true, actualReps: 12, actualWeightKg: null },
  ]);
  assert.equal(bodyweight.allCompleted, true);
  assert.equal(bodyweight.volumeKg, 0);
  assert.equal(bodyweight.actualReps, 27);
});

test('isCompletedSet reconhece boolean, 1 e "1" e ignora o resto', () => {
  assert.equal(isCompletedSet({ completed: true }), true);
  assert.equal(isCompletedSet({ completed: 1 }), true);
  assert.equal(isCompletedSet({ completed: '1' }), true);
  assert.equal(isCompletedSet({ completed: 0 }), false);
  assert.equal(isCompletedSet({ completed: false }), false);
  assert.equal(isCompletedSet(null), false);
});

test('status de execução é bloqueado até a Fase 5B', () => {
  for (const blocked of ['in_progress', 'paused', 'finished']) {
    assert.throws(
      () => assertExecutionStatusSupported(blocked),
      isAppError(422, 'BUSINESS_RULE_VIOLATION'),
    );
  }
  assert.equal(assertExecutionStatusSupported('canceled'), 'canceled');
  assert.equal(assertExecutionStatusSupported('planned'), 'planned');
});

test('mergeRepsRange preserva valores não enviados no PATCH', () => {
  const current = { plannedRepsMin: 8, plannedRepsMax: 10 };
  assert.deepEqual(mergeRepsRange({ plannedRepsMin: 6 }, current), { min: 6, max: 10 });
  assert.deepEqual(mergeRepsRange({ plannedRepsMax: 12 }, current), { min: 8, max: 12 });
  assert.deepEqual(mergeRepsRange({}, current), { min: 8, max: 10 });
  assert.deepEqual(mergeRepsRange({ plannedReps: 12 }, current), { min: 12, max: 12 });
  assert.deepEqual(mergeRepsRange({ min: 5 }, current), { min: 5, max: 10 });
  // Linhas cruas do MySQL (snake_case) também são aceitas como base.
  assert.deepEqual(
    mergeRepsRange({ plannedRepsMax: 15 }, { planned_reps_min: 10, planned_reps_max: 12 }),
    { min: 10, max: 15 },
  );
  assert.throws(
    () => mergeRepsRange({ plannedRepsMin: 20 }, current),
    isAppError(400, 'VALIDATION_ERROR'),
  );
});

test('numeração de séries compartilha o teto entre automática e manual', () => {
  assert.equal(normalizeSetNumber(100), 100);
  assert.throws(() => normalizeSetNumber(101), isAppError(400));
  assert.equal(normalizeSetNumber('  '), null);
  assert.equal(ensureGeneratedNumber(LIMITS.maxSets, { field: 'Número da série', max: LIMITS.maxSets }), 100);
  assert.throws(
    () => ensureGeneratedNumber(LIMITS.maxSets + 1, { field: 'Número da série', max: LIMITS.maxSets }),
    isAppError(422, 'BUSINESS_RULE_VIOLATION'),
  );
  assert.throws(
    () => ensureGeneratedNumber(SMALLINT_UNSIGNED_MAX + 1, {
      field: 'Sequência do dia',
      max: SMALLINT_UNSIGNED_MAX,
    }),
    isAppError(422, 'BUSINESS_RULE_VIOLATION'),
  );
});

test('conversões numéricas rejeitam espaços, arrays e booleanos', () => {
  assert.throws(() => parsePositiveInt(['12']), isAppError(400));
  assert.throws(() => parsePositiveInt('   '), isAppError(400));
  assert.throws(() => normalizeActualReps(['5']), isAppError(400));
  assert.throws(() => normalizeActualReps(true), isAppError(400));
  assert.throws(() => normalizeWeightKg(['10']), isAppError(400));
  assert.equal(normalizeActualReps('   '), null);
  assert.equal(normalizeWeightKg('   '), null);
  assert.equal(normalizeWeightKg(' 12,5 '), 12.5);
});

test('exerciseSnapshotName usa o catálogo e nunca nome vazio', () => {
  assert.equal(exerciseSnapshotName(7, '  Supino reto  '), 'Supino reto');
  assert.equal(exerciseSnapshotName(7, '   '), 'Exercício #7');
  assert.equal(exerciseSnapshotName(7, null), 'Exercício #7');
  const long = 'x'.repeat(LIMITS.exerciseName + 20);
  assert.equal(exerciseSnapshotName(7, long).length, LIMITS.exerciseName);
});

