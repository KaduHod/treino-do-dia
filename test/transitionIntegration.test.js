import assert from 'node:assert/strict';
import { test } from 'node:test';

import mysql from 'mysql2/promise';

import { createEntryService } from '../services/entryService.js';
import { createSessionService } from '../services/sessionService.js';
import { createSetService } from '../services/setService.js';
import { closePool } from '../services/db.js';

const ENABLED = process.env.PRUMO_TRANSITION_TEST === '1';
const TEST_SCHEMA = 'treino_transition_test';
const TEST_DATE = '2027-01-02';

/**
 * Ensaio reproduzível da transição (5A.2.2A).
 *
 * Só roda com opt-in explícito e recusa qualquer schema diferente de
 * `treino_transition_test`. Não é executado por `npm test` comum.
 * Comando:
 *   PRUMO_TRANSITION_TEST=1 node --env-file=.env --test \
 *     test/transitionIntegration.test.js
 *
 * O ambiente precisa ter 1001–1003 aplicadas e 2001 pendente. O teste limpa
 * apenas `TEST_DATE` no schema isolado antes/depois.
 */
test(
  'integração MySQL/API Go no schema treino_transition_test',
  { skip: ENABLED ? false : 'defina PRUMO_TRANSITION_TEST=1 e use o schema isolado' },
  async () => {
    assert.equal(
      process.env.MYSQL_DATABASE,
      TEST_SCHEMA,
      'MYSQL_DATABASE precisa ser treino_transition_test',
    );

    const connection = await mysql.createConnection({
      host: process.env.MYSQL_HOST,
      port: Number(process.env.MYSQL_PORT),
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: process.env.MYSQL_DATABASE,
      charset: 'utf8mb4',
      timezone: 'Z',
      dateStrings: true,
    });

    try {
      const [[target]] = await connection.query('SELECT DATABASE() AS databaseName');
      assert.equal(target.databaseName, TEST_SCHEMA);

      const [migrations] = await connection.query(
        `SELECT version
           FROM schema_migrations
          WHERE phase = 'transition'
          ORDER BY version`,
      );
      assert.deepEqual(
        migrations.map((row) => row.version),
        [
          '1001_transition_backfill_positions',
          '1002_transition_seed_preferences',
          '1003_transition_identity_constraints',
        ],
      );
      const [[contraction]] = await connection.query(
        "SELECT COUNT(*) AS total FROM schema_migrations WHERE version = '2001_contract_remove_entry_aggregates'",
      );
      assert.equal(Number(contraction.total), 0, '2001 não pode ser executada neste ensaio');

      const [entryColumns] = await connection.query(
        `SELECT COLUMN_NAME AS name, IS_NULLABLE AS nullable
           FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = 'workout_entries'
            AND COLUMN_NAME IN ('position', 'reps', 'weight_kg', 'done')`,
      );
      const byName = new Map(entryColumns.map((row) => [row.name, row.nullable]));
      assert.equal(byName.get('position'), 'NO');
      assert.equal(byName.get('reps'), 'NO');
      assert.equal(byName.get('weight_kg'), 'NO');
      assert.equal(byName.get('done'), 'NO');

      const [[activeColumn]] = await connection.query(
        `SELECT EXTRA AS extra
           FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = 'workouts'
            AND COLUMN_NAME = 'active_user_id'`,
      );
      assert.match(String(activeColumn.extra), /VIRTUAL GENERATED/i);

      const sessionService = createSessionService();
      const entryService = createEntryService();
      const setService = createSetService();

      await connection.execute(
        'DELETE FROM workouts WHERE user_id = ? AND workout_date = ?',
        [Number(process.env.DEFAULT_USER_ID || 1), TEST_DATE],
      );

      await assert.rejects(
        () => sessionService.createSession({ date: TEST_DATE }),
        (error) => error?.status === 409 && error?.code === 'FIRST_SESSION_REQUIRED',
      );

      const first = await entryService.createSessionWithEntry({
        date: TEST_DATE,
        name: 'Integração 5A.2.2A',
        exerciseId: 84,
      });
      assert.equal(first.session.sequenceInDay, 1);
      assert.equal(first.entry.position, 1);
      assert.ok(first.entry.exerciseName, 'snapshot vem da API Go');

      const repeated = await entryService.addEntry(first.session.id, { exerciseId: 84 });
      assert.equal(repeated.position, 2);
      assert.equal(repeated.exerciseId, first.entry.exerciseId);

      const additional = await sessionService.createSession({
        date: TEST_DATE,
        name: 'Sessão adicional',
      });
      assert.equal(additional.sequenceInDay, 2);
      const day = await sessionService.listDay(TEST_DATE);
      assert.deepEqual(day.map((session) => session.sequenceInDay), [1, 2]);

      const set = await setService.addSet(first.entry.id, {
        plannedReps: 10,
        plannedWeightKg: 0,
      });
      const completed = await setService.updateSet(set.id, {
        actualReps: 10,
        actualWeightKg: 0,
        completed: true,
      });
      assert.equal(completed.completed, true);
      const summary = await setService.getEntrySummary(first.entry.id);
      assert.equal(summary.completion.allCompleted, true);
      assert.equal(summary.completion.volumeKg, 0, 'carga zero não gera volume fictício');
    } finally {
      await connection
        .execute(
          'DELETE FROM workouts WHERE user_id = ? AND workout_date = ?',
          [Number(process.env.DEFAULT_USER_ID || 1), TEST_DATE],
        )
        .catch(() => undefined);
      await connection.end();
      await closePool();
    }
  },
);
