#!/usr/bin/env node
/**
 * Runner de migrations da Fase 4A.
 *
 * Regras principais:
 * - `up` sem `--phase` executa SOMENTE a expansão.
 * - `transition` e `contraction` exigem `--phase` explícito e dependem das
 *   fases anteriores registradas em `schema_migrations`.
 * - Nenhuma migration roda automaticamente ao iniciar a aplicação.
 * - `selftest` e `list` não abrem conexão com o banco.
 *
 * DDL no MySQL faz commit implícito: não há rollback automático de uma
 * migration parcialmente aplicada. O runner registra sucesso apenas depois de
 * executar o arquivo inteiro.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import mysql from 'mysql2/promise';

import { config } from '../config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS_DIR = path.join(ROOT, 'db', 'migrations');
const LOCK_NAME = 'prumo_schema_migrations';
const LOCK_TIMEOUT_SECONDS = 10;
const UTC_TIME_ZONE = '+00:00';
const MYSQL_MIN_MAJOR = 8;
const MYSQL_MIN_MINOR = 4;
const FILE_RE = /^(\d{4})_([a-z0-9_]+)\.sql$/;

const PHASES = [
  { name: 'expansion', kind: 'Expansão', min: 0, max: 999 },
  { name: 'transition', kind: 'Transição', min: 1000, max: 1999 },
  { name: 'contraction', kind: 'Contração', min: 2000, max: 2999 },
];
const PHASE_BY_NAME = new Map(PHASES.map((phase) => [phase.name, phase]));
const PHASE_ORDER = new Map(PHASES.map((phase, index) => [phase.name, index]));

const REQUIRED_FILES = [
  'expansion/0001_expand_session_core.sql',
  'expansion/0002_expand_user_features.sql',
  'transition/1001_transition_backfill_positions.sql',
  'transition/1002_transition_seed_preferences.sql',
  'transition/1003_transition_identity_constraints.sql',
  'contraction/2001_contract_remove_entry_aggregates.sql',
];

const CORE_TABLES = ['users', 'workouts', 'workout_entries'];
const EXPANDED_TABLES = [
  ...CORE_TABLES,
  'workout_sets',
  'routines',
  'routine_entries',
  'routine_sets',
  'favorites',
  'user_preferences',
  'user_goals',
];

const DEFINITIVE_TABLES = [
  'users',
  'workouts',
  'workout_entries',
  'workout_sets',
  'routines',
  'routine_entries',
  'routine_sets',
  'favorites',
  'user_preferences',
  'user_goals',
  'schema_migrations',
];

// Contrato mínimo do baseline: tipos, nullability, defaults, geração e
// constraints essenciais que distinguem o schema definitivo do schema antigo.
const DEFINITIVE_COLUMNS = [
  { table: 'workouts', column: 'user_id', columnType: 'bigint unsigned', isNullable: 'NO' },
  { table: 'workouts', column: 'workout_date', columnType: 'date', isNullable: 'NO' },
  { table: 'workouts', column: 'routine_id', columnType: 'bigint unsigned', isNullable: 'YES' },
  {
    table: 'workouts',
    column: 'sequence_in_day',
    columnType: 'smallint unsigned',
    isNullable: 'NO',
    columnDefault: '1',
  },
  {
    table: 'workouts',
    column: 'paused_seconds',
    columnType: 'int unsigned',
    isNullable: 'NO',
    columnDefault: '0',
  },
  { table: 'workouts', column: 'finished_at', columnType: 'datetime(3)', isNullable: 'YES' },
  {
    table: 'workouts',
    column: 'active_user_id',
    columnType: 'bigint unsigned',
    isNullable: 'YES',
    extraIncludes: 'VIRTUAL GENERATED',
    generationIncludes: 'in_progress',
  },
  {
    table: 'workouts',
    column: 'status',
    columnType: "enum('planned','in_progress','paused','finished','canceled')",
    isNullable: 'NO',
    columnDefault: 'planned',
  },
  {
    table: 'workout_entries',
    column: 'workout_id',
    columnType: 'bigint unsigned',
    isNullable: 'NO',
  },
  {
    table: 'workout_entries',
    column: 'exercise_id',
    columnType: 'int unsigned',
    isNullable: 'NO',
  },
  {
    table: 'workout_entries',
    column: 'position',
    columnType: 'smallint unsigned',
    isNullable: 'NO',
  },
  { table: 'workout_entries', column: 'notes', columnType: 'varchar(500)', isNullable: 'YES' },
  {
    table: 'workout_sets',
    column: 'actual_reps',
    columnType: 'smallint unsigned',
    isNullable: 'YES',
  },
  {
    table: 'workout_sets',
    column: 'completed',
    columnType: 'tinyint(1)',
    isNullable: 'NO',
    columnDefault: '0',
  },
  { table: 'workout_sets', column: 'completed_at', columnType: 'datetime(3)', isNullable: 'YES' },
  {
    table: 'routines',
    column: 'is_archived',
    columnType: 'tinyint(1)',
    isNullable: 'NO',
    columnDefault: '0',
  },
  {
    table: 'routine_entries',
    column: 'position',
    columnType: 'smallint unsigned',
    isNullable: 'NO',
  },
  {
    table: 'routine_sets',
    column: 'planned_weight_kg',
    columnType: 'decimal(6,2)',
    isNullable: 'YES',
  },
  {
    table: 'favorites',
    column: 'exercise_id',
    columnType: 'int unsigned',
    isNullable: 'NO',
  },
  {
    table: 'user_preferences',
    column: 'default_rest_seconds',
    columnType: 'int unsigned',
    isNullable: 'NO',
    columnDefault: '60',
  },
  {
    table: 'user_preferences',
    column: 'timezone',
    columnType: 'varchar(64)',
    isNullable: 'NO',
    columnDefault: 'UTC',
  },
  {
    table: 'user_goals',
    column: 'target_value',
    columnType: 'decimal(10,2)',
    isNullable: 'NO',
  },
  {
    table: 'schema_migrations',
    column: 'version',
    columnType: 'varchar(64)',
    isNullable: 'NO',
  },
  {
    table: 'schema_migrations',
    column: 'phase',
    columnType: "enum('expansion','transition','contraction')",
    isNullable: 'NO',
  },
  {
    table: 'schema_migrations',
    column: 'checksum',
    columnType: 'char(64)',
    isNullable: 'NO',
  },
  {
    table: 'schema_migrations',
    column: 'applied_at',
    columnType: 'datetime(3)',
    isNullable: 'NO',
  },
];

const DEFINITIVE_INDEXES = [
  { table: 'users', name: 'PRIMARY', unique: true, columns: ['id'] },
  { table: 'users', name: 'uq_users_username', unique: true, columns: ['username'] },
  { table: 'users', name: 'uq_users_email', unique: true, columns: ['email'] },
  { table: 'routines', name: 'PRIMARY', unique: true, columns: ['id'] },
  {
    table: 'routines',
    name: 'idx_routines_user_archived_updated',
    unique: false,
    columns: ['user_id', 'is_archived', 'updated_at'],
  },
  { table: 'routine_entries', name: 'PRIMARY', unique: true, columns: ['id'] },
  {
    table: 'routine_entries',
    name: 'uq_routine_entries_routine_position',
    unique: true,
    columns: ['routine_id', 'position'],
  },
  {
    table: 'routine_entries',
    name: 'idx_routine_entries_routine_exercise',
    unique: false,
    columns: ['routine_id', 'exercise_id'],
  },
  {
    table: 'routine_entries',
    name: 'idx_routine_entries_exercise',
    unique: false,
    columns: ['exercise_id'],
  },
  { table: 'routine_sets', name: 'PRIMARY', unique: true, columns: ['id'] },
  {
    table: 'routine_sets',
    name: 'uq_routine_sets_entry_number',
    unique: true,
    columns: ['routine_entry_id', 'set_number'],
  },
  { table: 'workouts', name: 'PRIMARY', unique: true, columns: ['id'] },
  {
    table: 'workouts',
    name: 'uq_workouts_user_date_sequence',
    unique: true,
    columns: ['user_id', 'workout_date', 'sequence_in_day'],
  },
  {
    table: 'workouts',
    name: 'uq_workouts_active_user',
    unique: true,
    columns: ['active_user_id'],
  },
  {
    table: 'workouts',
    name: 'idx_workouts_user_status',
    unique: false,
    columns: ['user_id', 'status'],
  },
  {
    table: 'workouts',
    name: 'idx_workouts_routine',
    unique: false,
    columns: ['routine_id'],
  },
  { table: 'workout_entries', name: 'PRIMARY', unique: true, columns: ['id'] },
  {
    table: 'workout_entries',
    name: 'uq_entries_workout_position',
    unique: true,
    columns: ['workout_id', 'position'],
  },
  {
    table: 'workout_entries',
    name: 'idx_entries_workout_exercise',
    unique: false,
    columns: ['workout_id', 'exercise_id'],
  },
  {
    table: 'workout_entries',
    name: 'idx_entries_exercise',
    unique: false,
    columns: ['exercise_id'],
  },
  { table: 'workout_sets', name: 'PRIMARY', unique: true, columns: ['id'] },
  {
    table: 'workout_sets',
    name: 'uq_workout_sets_entry_number',
    unique: true,
    columns: ['workout_entry_id', 'set_number'],
  },
  {
    table: 'workout_sets',
    name: 'idx_workout_sets_entry_completed',
    unique: false,
    columns: ['workout_entry_id', 'completed'],
  },
  {
    table: 'favorites',
    name: 'PRIMARY',
    unique: true,
    columns: ['user_id', 'exercise_id'],
  },
  {
    table: 'favorites',
    name: 'idx_favorites_exercise',
    unique: false,
    columns: ['exercise_id'],
  },
  { table: 'user_preferences', name: 'PRIMARY', unique: true, columns: ['user_id'] },
  { table: 'user_goals', name: 'PRIMARY', unique: true, columns: ['id'] },
  {
    table: 'user_goals',
    name: 'idx_user_goals_user_status',
    unique: false,
    columns: ['user_id', 'status'],
  },
  {
    table: 'user_goals',
    name: 'idx_user_goals_user_type',
    unique: false,
    columns: ['user_id', 'goal_type'],
  },
  {
    table: 'user_goals',
    name: 'idx_user_goals_exercise',
    unique: false,
    columns: ['exercise_id'],
  },
  { table: 'schema_migrations', name: 'PRIMARY', unique: true, columns: ['version'] },
  {
    table: 'schema_migrations',
    name: 'idx_schema_migrations_phase_applied',
    unique: false,
    columns: ['phase', 'applied_at'],
  },
];


const DEFINITIVE_CHECKS = [
  ['users', 'chk_users_is_active'],
  ['routines', 'chk_routines_name'],
  ['routines', 'chk_routines_is_archived'],
  ['routine_entries', 'chk_routine_entries_position'],
  ['routine_entries', 'chk_routine_entries_exercise'],
  ['routine_sets', 'chk_routine_sets_set_number'],
  ['routine_sets', 'chk_routine_sets_planned_reps'],
  ['routine_sets', 'chk_routine_sets_planned_weight'],
  ['workouts', 'chk_workouts_sequence'],
  ['workouts', 'chk_workouts_finished_requires_start'],
  ['workouts', 'chk_workouts_finished_after_start'],
  ['workouts', 'chk_workouts_paused_before_finish'],
  ['workout_entries', 'chk_entries_position'],
  ['workout_entries', 'chk_entries_exercise'],
  ['workout_sets', 'chk_workout_sets_set_number'],
  ['workout_sets', 'chk_workout_sets_planned_reps'],
  ['workout_sets', 'chk_workout_sets_actual_reps'],
  ['workout_sets', 'chk_workout_sets_planned_weight'],
  ['workout_sets', 'chk_workout_sets_actual_weight'],
  ['workout_sets', 'chk_workout_sets_completed'],
  ['workout_sets', 'chk_workout_sets_completed_at'],
  ['favorites', 'chk_favorites_exercise'],
  ['user_preferences', 'chk_user_preferences_rest'],
  ['user_preferences', 'chk_user_preferences_week'],
  ['user_preferences', 'chk_user_preferences_locale'],
  ['user_preferences', 'chk_user_preferences_timezone'],
  ['user_goals', 'chk_user_goals_exercise'],
  ['user_goals', 'chk_user_goals_target_value'],
  ['user_goals', 'chk_user_goals_target_unit'],
  ['user_goals', 'chk_user_goals_dates'],
  ['user_goals', 'chk_user_goals_achieved_at'],
];

const DEFINITIVE_FOREIGN_KEYS = [
  ['routines', 'fk_routines_user', 'users', 'CASCADE'],
  ['routine_entries', 'fk_routine_entries_routine', 'routines', 'CASCADE'],
  ['routine_sets', 'fk_routine_sets_entry', 'routine_entries', 'CASCADE'],
  ['workouts', 'fk_workouts_user', 'users', 'CASCADE'],
  ['workouts', 'fk_workouts_routine', 'routines', 'SET NULL'],
  ['workout_entries', 'fk_entries_workout', 'workouts', 'CASCADE'],
  ['workout_sets', 'fk_workout_sets_entry', 'workout_entries', 'CASCADE'],
  ['favorites', 'fk_favorites_user', 'users', 'CASCADE'],
  ['user_preferences', 'fk_user_preferences_user', 'users', 'CASCADE'],
  ['user_goals', 'fk_user_goals_user', 'users', 'CASCADE'],
];

// Objetos que só existem depois de uma migration. Se a versão ainda está
// pendente mas o objeto já existe, houve aplicação parcial/manual: o runner
// bloqueia e exige inspeção, em vez de tentar reaplicar automaticamente.
const PARTIAL_MARKERS = {
  '0001_expand_session_core': [
    { kind: 'table', name: 'routines', label: 'tabela routines' },
    { kind: 'table', name: 'workout_sets', label: 'tabela workout_sets' },
    {
      kind: 'column',
      table: 'workouts',
      name: 'active_user_id',
      label: 'coluna workouts.active_user_id',
    },
    {
      kind: 'column',
      table: 'workout_entries',
      name: 'position',
      label: 'coluna workout_entries.position',
    },
    {
      kind: 'check',
      table: 'workout_entries',
      name: 'chk_entries_exercise',
      label: 'CHECK workout_entries.chk_entries_exercise',
    },
  ],
  '0002_expand_user_features': [
    { kind: 'table', name: 'favorites', label: 'tabela favorites' },
    { kind: 'table', name: 'user_preferences', label: 'tabela user_preferences' },
    { kind: 'table', name: 'user_goals', label: 'tabela user_goals' },
  ],
  '1001_transition_backfill_positions': [
    {
      kind: 'index',
      table: 'workout_entries',
      name: 'uq_entries_workout_position',
      label: 'índice uq_entries_workout_position',
    },
  ],
  '1003_transition_identity_constraints': [
    {
      kind: 'index',
      table: 'workouts',
      name: 'uq_workouts_user_date_sequence',
      label: 'índice uq_workouts_user_date_sequence',
    },
    {
      kind: 'index',
      table: 'workout_entries',
      name: 'idx_entries_workout_exercise',
      label: 'índice idx_entries_workout_exercise',
    },
    {
      kind: 'check',
      table: 'workout_entries',
      name: 'chk_entries_position',
      label: 'CHECK workout_entries.chk_entries_position',
    },
  ],
  '2001_contract_remove_entry_aggregates': [
    {
      kind: 'columnAbsent',
      table: 'workout_entries',
      name: 'reps',
      label: 'coluna legada workout_entries.reps ausente',
    },
    {
      kind: 'columnAbsent',
      table: 'workout_entries',
      name: 'weight_kg',
      label: 'coluna legada workout_entries.weight_kg ausente',
    },
    {
      kind: 'columnAbsent',
      table: 'workout_entries',
      name: 'done',
      label: 'coluna legada workout_entries.done ausente',
    },
  ],
};


export function computeChecksum(content) {
  return createHash('sha256').update(content).digest('hex');
}

function sortMigrations(migrations) {
  return [...migrations].sort((a, b) => {
    const phaseDiff = PHASE_ORDER.get(a.phase) - PHASE_ORDER.get(b.phase);
    if (phaseDiff !== 0) return phaseDiff;
    return a.prefix - b.prefix || a.version.localeCompare(b.version);
  });
}

export async function loadMigrations({ rootDir = MIGRATIONS_DIR } = {}) {
  const migrations = [];
  const seenVersions = new Set();

  for (const phase of PHASES) {
    const phaseDir = path.join(rootDir, phase.name);
    let entries;
    try {
      entries = await readdir(phaseDir, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.sql')) continue;
      const match = FILE_RE.exec(entry.name);
      if (!match) {
        throw new Error(`Nome de migration inválido: ${phase.name}/${entry.name}`);
      }

      const prefix = Number(match[1]);
      if (prefix < phase.min || prefix > phase.max) {
        throw new Error(
          `Prefixo ${match[1]} fora da faixa ${phase.min}-${phase.max} em ${phase.name}/${entry.name}`,
        );
      }

      const version = entry.name.slice(0, -'.sql'.length);
      if (seenVersions.has(version)) {
        throw new Error(`Versão de migration duplicada: ${version}`);
      }
      seenVersions.add(version);

      const filePath = path.join(phaseDir, entry.name);
      const sql = await readFile(filePath, 'utf8');
      migrations.push({
        phase: phase.name,
        phaseKind: phase.kind,
        prefix,
        version,
        name: entry.name,
        filePath,
        checksum: computeChecksum(sql),
        sql,
      });
    }
  }

  return sortMigrations(migrations);
}

export function validateMigrationSet(migrations) {
  const errors = [];
  const versions = new Set();
  const prefixes = new Set();

  for (const migration of migrations) {
    if (!PHASE_BY_NAME.has(migration.phase)) {
      errors.push(`Fase inválida: ${migration.phase}`);
    }
    if (versions.has(migration.version)) {
      errors.push(`Versão duplicada: ${migration.version}`);
    }
    versions.add(migration.version);
    if (prefixes.has(migration.prefix)) {
      errors.push(`Prefixo duplicado entre migrations: ${migration.prefix}`);
    }
    prefixes.add(migration.prefix);
    if (!/^[a-f0-9]{64}$/.test(migration.checksum)) {
      errors.push(`Checksum inválido: ${migration.version}`);
    }
    const expected = computeChecksum(migration.sql);
    if (expected !== migration.checksum) {
      errors.push(`Checksum instável: ${migration.version}`);
    }
  }

  const available = new Set(migrations.map((migration) => `${migration.phase}/${migration.name}`));
  for (const required of REQUIRED_FILES) {
    if (!available.has(required)) errors.push(`Migration obrigatória ausente: ${required}`);
  }

  for (const phase of PHASES) {
    const phaseMigrations = migrations.filter((migration) => migration.phase === phase.name);
    for (let index = 1; index < phaseMigrations.length; index += 1) {
      if (phaseMigrations[index - 1].prefix >= phaseMigrations[index].prefix) {
        errors.push(`Ordem não determinística em ${phase.name}`);
      }
    }
  }

  return errors;
}

async function createConnection() {
  return mysql.createConnection({
    host: config.database.host,
    port: config.database.port,
    user: config.database.user,
    password: config.database.password,
    database: config.database.name,
    charset: 'utf8mb4',
    timezone: 'Z',
    dateStrings: true,
    multipleStatements: true,
  });
}

function normalizeType(value) {
  return String(value ?? '').toLowerCase().replace(/\s+/g, '');
}

async function readSchemaState(connection) {
  const [tableRows] = await connection.query(
    `SELECT TABLE_NAME AS tableName
       FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()`,
  );
  const [columnRows] = await connection.query(
    `SELECT TABLE_NAME AS tableName,
            COLUMN_NAME AS columnName,
            COLUMN_TYPE AS columnType,
            IS_NULLABLE AS isNullable,
            COLUMN_DEFAULT AS columnDefault,
            EXTRA AS extra,
            GENERATION_EXPRESSION AS generationExpression
       FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()`,
  );
  const [indexRows] = await connection.query(
    `SELECT TABLE_NAME AS tableName,
            INDEX_NAME AS indexName,
            NON_UNIQUE AS nonUnique,
            SEQ_IN_INDEX AS sequenceInIndex,
            COLUMN_NAME AS columnName
       FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
      ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`,
  );
  const [constraintRows] = await connection.query(
    `SELECT TABLE_NAME AS tableName,
            CONSTRAINT_NAME AS constraintName,
            CONSTRAINT_TYPE AS constraintType
       FROM information_schema.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE()`,
  );
  const [foreignKeyRows] = await connection.query(
    `SELECT TABLE_NAME AS tableName,
            CONSTRAINT_NAME AS constraintName,
            REFERENCED_TABLE_NAME AS referencedTableName,
            DELETE_RULE AS deleteRule
       FROM information_schema.REFERENTIAL_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = DATABASE()`,
  );

  const tables = new Set(tableRows.map((row) => row.tableName));
  const columns = new Map();
  for (const row of columnRows) {
    columns.set(`${row.tableName}.${row.columnName}`, row);
  }

  const indexes = new Map();
  for (const row of indexRows) {
    const key = `${row.tableName}.${row.indexName}`;
    if (!indexes.has(key)) {
      indexes.set(key, {
        tableName: row.tableName,
        indexName: row.indexName,
        unique: Number(row.nonUnique) === 0,
        columns: [],
      });
    }
    indexes.get(key).columns[Number(row.sequenceInIndex) - 1] = row.columnName;
  }

  const constraints = new Map();
  for (const row of constraintRows) {
    constraints.set(`${row.tableName}.${row.constraintName}`, row.constraintType);
  }

  const foreignKeys = new Map();
  for (const row of foreignKeyRows) {
    foreignKeys.set(`${row.tableName}.${row.constraintName}`, row);
  }

  return { tables, columns, indexes, constraints, foreignKeys };
}


async function assertMysqlTarget(connection) {
  const [rows] = await connection.query(
    `SELECT VERSION() AS version,
            @@version_comment AS versionComment,
            DATABASE() AS databaseName`,
  );
  const target = rows[0] ?? {};
  const databaseName = String(target.databaseName ?? '');
  if (!databaseName) {
    throw new Error('Nenhum schema selecionado. Configure MYSQL_DATABASE no .env.');
  }
  if (databaseName !== config.database.name) {
    throw new Error(
      `Schema conectado (${databaseName}) difere de MYSQL_DATABASE (${config.database.name}).`,
    );
  }

  const version = String(target.version ?? '');
  const versionComment = String(target.versionComment ?? '');
  if (/mariadb/i.test(version) || /mariadb/i.test(versionComment)) {
    throw new Error(`MySQL 8.4+ é obrigatório; servidor detectado: ${version} (${versionComment}).`);
  }
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
  if (!match) {
    throw new Error(`Não foi possível interpretar a versão do MySQL: ${version}.`);
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (major < MYSQL_MIN_MAJOR || (major === MYSQL_MIN_MAJOR && minor < MYSQL_MIN_MINOR)) {
    throw new Error(
      `MySQL ${MYSQL_MIN_MAJOR}.${MYSQL_MIN_MINOR}+ é obrigatório; servidor detectado: ${version}.`,
    );
  }
  console.log(`[migrations] MySQL ${version} · schema ${databaseName}`);
}

async function configureUtcSession(connection) {
  await connection.query(`SET SESSION time_zone = '${UTC_TIME_ZONE}'`);
  const [rows] = await connection.query(
    'SELECT @@session.time_zone AS timeZone',
  );
  const timeZone = String(rows[0]?.timeZone ?? '');
  if (![UTC_TIME_ZONE, 'UTC'].includes(timeZone)) {
    throw new Error(
      `Timezone UTC não confirmado na sessão MySQL (recebido: ${timeZone || '(vazio)'}).`,
    );
  }
  console.log(`[migrations] timezone da sessão: ${timeZone}`);
}

function assertRequiredTables(state, requiredTables, context) {
  const missing = requiredTables.filter((table) => !state.tables.has(table));
  if (missing.length > 0) {
    throw new Error(`${context}: tabelas obrigatórias ausentes: ${missing.join(', ')}.`);
  }
}

function markerPresent(state, marker) {
  const columnKey = `${marker.table}.${marker.name}`;
  switch (marker.kind) {
    case 'table':
      return state.tables.has(marker.name);
    case 'column':
      return state.columns.has(columnKey);
    case 'columnAbsent':
      return !state.columns.has(columnKey);
    case 'index':
      return state.indexes.has(columnKey);
    case 'check':
      return state.constraints.get(columnKey) === 'CHECK';
    default:
      return false;
  }
}

function collectPartialIssues(state, pending) {
  const issues = [];
  for (const migration of pending) {
    const markers = PARTIAL_MARKERS[migration.version] ?? [];
    for (const marker of markers) {
      if (markerPresent(state, marker)) issues.push(`${migration.version}: ${marker.label}`);
    }
  }
  return issues;
}

function assertNoPartialApplication(state, pending) {
  const issues = collectPartialIssues(state, pending);
  if (issues.length === 0) return;
  throw new Error(
    'Possível aplicação parcial detectada antes de reaplicar migrations:\n- '
    + `${issues.join('\n- ')}\n`
    + 'O runner NÃO repara nem reaplica automaticamente. Interrompa, inspecione '
    + 'information_schema, compare com o arquivo e restaure o backup ou regularize '
    + 'manualmente com autorização explícita.',
  );
}


async function schemaMigrationsExists(connection) {
  const [rows] = await connection.query(
    `SELECT 1 AS present
       FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'schema_migrations'
      LIMIT 1`,
  );
  return rows.length > 0;
}

async function ensureSchemaMigrations(connection) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    VARCHAR(64)  NOT NULL,
      name       VARCHAR(255) NOT NULL,
      phase      ENUM('expansion', 'transition', 'contraction') NOT NULL,
      checksum   CHAR(64)     NOT NULL,
      applied_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (version),
      KEY idx_schema_migrations_phase_applied (phase, applied_at)
    ) ENGINE=InnoDB
      DEFAULT CHARSET=utf8mb4
      COLLATE=utf8mb4_0900_ai_ci
      COMMENT='Controle de migrations aplicadas'
  `);
}

async function readApplied(connection) {
  if (!(await schemaMigrationsExists(connection))) {
    return { exists: false, rows: [] };
  }
  const [rows] = await connection.query(
    `SELECT version, name, phase, checksum, applied_at
       FROM schema_migrations
      ORDER BY applied_at, version`,
  );
  return { exists: true, rows };
}

function validateApplied(appliedRows, migrations) {
  const byVersion = new Map(migrations.map((migration) => [migration.version, migration]));
  const errors = [];

  for (const row of appliedRows) {
    const migration = byVersion.get(row.version);
    if (!migration) {
      errors.push(`Registro sem arquivo correspondente: ${row.version}`);
      continue;
    }
    if (migration.checksum !== row.checksum) {
      errors.push(`Checksum alterado após execução: ${row.version}`);
    }
    if (migration.phase !== row.phase) {
      errors.push(`Fase divergente para ${row.version}: banco=${row.phase}, arquivo=${migration.phase}`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Migrations aplicadas não conferem:\n- ${errors.join('\n- ')}`);
  }
}

function ensurePrerequisites(phaseName, appliedRows, migrations) {
  const appliedVersions = new Set(appliedRows.map((row) => row.version));
  const targetIndex = PHASE_ORDER.get(phaseName);

  for (const phase of PHASES) {
    if (PHASE_ORDER.get(phase.name) >= targetIndex) break;
    const pending = migrations
      .filter((migration) => migration.phase === phase.name)
      .filter((migration) => !appliedVersions.has(migration.version));
    if (pending.length > 0) {
      throw new Error(
        `A fase ${phase.name} não está completa. Pendentes: ${pending.map((m) => m.version).join(', ')}`,
      );
    }
  }
}

async function acquireLock(connection) {
  const [rows] = await connection.query('SELECT GET_LOCK(?, ?) AS locked', [
    LOCK_NAME,
    LOCK_TIMEOUT_SECONDS,
  ]);
  if (Number(rows[0]?.locked) !== 1) {
    throw new Error(
      `Não foi possível obter o lock ${LOCK_NAME} em ${LOCK_TIMEOUT_SECONDS}s. `
      + 'Outra execução pode estar em andamento.',
    );
  }
}

async function releaseLock(connection) {
  try {
    await connection.query('SELECT RELEASE_LOCK(?) AS released', [LOCK_NAME]);
  } catch (error) {
    console.error(`[migrations] aviso: falha ao liberar lock: ${error.message}`);
  }
}

function printHelp() {
  console.log(`Uso: node --env-file=.env scripts/migrations.js <comando> [opções]

Comandos:
  list                         Lista arquivos e checksums (não conecta ao banco)
  selftest                     Valida ordenação e checksum (não conecta ao banco)
  status [--phase=...]         Mostra aplicadas/pendentes (somente leitura)
  up [--phase=...] [--dry-run] Aplica a fase; padrão: expansion
  baseline --confirm-clean-install
                               Registra migrations em instalação limpa, sem executar SQL

Opções:
  --phase=expansion|transition|contraction
  --dry-run                    Inspeciona sem escrever (usar com up)
  --confirm-clean-install      Confirmação obrigatória do baseline
  --confirm-transition         Confirmação obrigatória para executar transition
  --confirm-contraction        Confirmação obrigatória para executar contraction

Observações:
  - up sem --phase nunca executa transition/contraction.
  - transition depende da expansão completa; contraction depende da transição.
  - transition e contraction exigem escritores antigos parados e backup verificado.
  - O runner verifica MySQL 8.4+, schema, timezone UTC, tabelas e possível aplicação parcial.
  - DDL no MySQL faz commit implícito; não há rollback nem reaplicação automática.
`);
}

function formatStatus(migrations, appliedRows, phaseName = null) {
  const appliedByVersion = new Map(appliedRows.map((row) => [row.version, row]));
  const relevant = migrations.filter((migration) => !phaseName || migration.phase === phaseName);
  let currentPhase = null;

  for (const migration of relevant) {
    if (migration.phase !== currentPhase) {
      currentPhase = migration.phase;
      console.log(`\n[${migration.phase}]`);
    }
    const applied = appliedByVersion.get(migration.version);
    const label = applied ? 'APLICADA' : 'PENDENTE';
    console.log(`  ${label.padEnd(8)} ${migration.version}  ${migration.checksum.slice(0, 12)}`);
  }
  if (relevant.length === 0) console.log('Nenhuma migration encontrada para a fase solicitada.');
}

async function runList() {
  const migrations = await loadMigrations();
  const errors = validateMigrationSet(migrations);
  if (errors.length > 0) throw new Error(errors.join('\n'));

  console.log(`Migrations encontradas: ${migrations.length}`);
  for (const migration of migrations) {
    console.log(
      `${migration.phase.padEnd(12)} ${migration.version.padEnd(48)} ${migration.checksum}`,
    );
  }
}

async function runSelftest() {
  const migrations = await loadMigrations();
  const errors = validateMigrationSet(migrations);
  if (errors.length > 0) throw new Error(errors.join('\n'));

  const phases = PHASES.map((phase) => {
    const total = migrations.filter((migration) => migration.phase === phase.name).length;
    return `${phase.name}=${total}`;
  }).join(', ');
  const first = migrations[0]?.version ?? '(vazio)';
  const last = migrations[migrations.length - 1]?.version ?? '(vazio)';

  console.log('Selftest de migrations: OK');
  console.log(`  fases: ${phases}`);
  console.log(`  ordem: ${first} -> ${last}`);
  console.log(`  checksums: ${migrations.length} válidos (SHA-256)`);
  console.log('  conexão com o banco: nenhuma');
}

async function runStatus(phaseName = null) {
  const migrations = await loadMigrations();
  const errors = validateMigrationSet(migrations);
  if (errors.length > 0) throw new Error(errors.join('\n'));
  if (phaseName && !PHASE_BY_NAME.has(phaseName)) {
    throw new Error(`Fase inválida: ${phaseName}`);
  }

  const connection = await createConnection();
  try {
    await assertMysqlTarget(connection);
    await configureUtcSession(connection);
    await connection.query('START TRANSACTION READ ONLY');
    const applied = await readApplied(connection);
    validateApplied(applied.rows, migrations);
    if (!applied.exists) {
      console.log('schema_migrations ainda não existe; todas as migrations estão pendentes.');
    }
    const appliedVersions = new Set(applied.rows.map((row) => row.version));
    const pending = migrations.filter((migration) => !appliedVersions.has(migration.version));
    const partialIssues = collectPartialIssues(await readSchemaState(connection), pending);
    if (partialIssues.length > 0) {
      console.log('AVISO: possível aplicação parcial (não reparada automaticamente):');
      for (const issue of partialIssues) console.log(`  ${issue}`);
    }
    formatStatus(migrations, applied.rows, phaseName);
    await connection.query('COMMIT');
  } finally {
    await connection.end();
  }
}

async function runUp({
  phaseName = 'expansion',
  dryRun = false,
  confirmTransition = false,
  confirmContraction = false,
} = {}) {
  if (!PHASE_BY_NAME.has(phaseName)) {
    throw new Error(`Fase inválida: ${phaseName}`);
  }
  if (!dryRun && phaseName === 'transition' && !confirmTransition) {
    throw new Error(
      'A transição estrutural exige --confirm-transition. Execute somente na janela '
      + 'coordenada da Fase 5A, com escritores antigos interrompidos e backup verificado.',
    );
  }
  if (!dryRun && phaseName === 'contraction' && !confirmContraction) {
    throw new Error(
      'A contração exige --confirm-contraction. Execute somente na Fase 5C, após '
      + 'validação funcional, backup verificado e autorização explícita.',
    );
  }

  const migrations = await loadMigrations();
  const errors = validateMigrationSet(migrations);
  if (errors.length > 0) throw new Error(errors.join('\n'));

  const connection = await createConnection();
  let locked = false;
  try {
    await acquireLock(connection);
    locked = true;
    await assertMysqlTarget(connection);
    await configureUtcSession(connection);

    const applied = await readApplied(connection);
    validateApplied(applied.rows, migrations);
    ensurePrerequisites(phaseName, applied.rows, migrations);

    const appliedVersions = new Set(applied.rows.map((row) => row.version));
    const pending = migrations
      .filter((migration) => migration.phase === phaseName)
      .filter((migration) => !appliedVersions.has(migration.version));

    if (pending.length === 0) {
      console.log(`Fase ${phaseName}: nenhuma migration pendente.`);
      return;
    }

    const state = await readSchemaState(connection);
    assertRequiredTables(
      state,
      phaseName === 'expansion' ? CORE_TABLES : EXPANDED_TABLES,
      `Fase ${phaseName}`,
    );
    assertNoPartialApplication(state, pending);

    if (dryRun) {
      console.log(`DRY-RUN da fase ${phaseName} (nenhuma escrita será feita):`);
      for (const migration of pending) console.log(`  PENDENTE ${migration.version}`);
      return;
    }

    await ensureSchemaMigrations(connection);
    for (const migration of pending) {
      console.log(`Aplicando ${migration.phase}/${migration.name}...`);
      try {
        await connection.query(migration.sql);
      } catch (error) {
        throw new Error(
          `Falha ao aplicar ${migration.version}: ${error.sqlMessage || error.message}. `
          + 'A migration NÃO foi registrada. O DDL pode ter sido aplicado parcialmente; '
          + 'não reexecute automaticamente. Inspecione information_schema e siga o '
          + 'procedimento de recuperação em references/DATABASE.md.',
        );
      }
      try {
        await connection.query(
          `INSERT INTO schema_migrations (version, name, phase, checksum)
           VALUES (?, ?, ?, ?)`,
          [migration.version, migration.name, migration.phase, migration.checksum],
        );
      } catch (error) {
        throw new Error(
          `A migration ${migration.version} foi executada, mas o registro em `
          + `schema_migrations falhou: ${error.sqlMessage || error.message}. `
          + 'Inspecione o schema e regularize o registro manualmente com autorização; '
          + 'não reexecute o arquivo.',
        );
      }
      console.log(`  OK ${migration.version}`);
    }
    console.log(`Fase ${phaseName}: ${pending.length} migration(s) aplicada(s).`);
  } finally {
    if (locked) await releaseLock(connection);
    await connection.end();
  }
}

async function assertDefinitiveSchema(connection) {
  const state = await readSchemaState(connection);
  const errors = [];

  const missingTables = DEFINITIVE_TABLES.filter((table) => !state.tables.has(table));
  if (missingTables.length > 0) {
    errors.push(`tabelas ausentes: ${missingTables.join(', ')}`);
  }

  for (const expected of DEFINITIVE_COLUMNS) {
    const key = `${expected.table}.${expected.column}`;
    const meta = state.columns.get(key);
    if (!meta) {
      errors.push(`coluna ausente: ${key}`);
      continue;
    }
    if (normalizeType(meta.columnType) !== normalizeType(expected.columnType)) {
      errors.push(
        `${key}: tipo ${meta.columnType} (esperado ${expected.columnType})`,
      );
    }
    if (meta.isNullable !== expected.isNullable) {
      errors.push(
        `${key}: IS_NULLABLE=${meta.isNullable} (esperado ${expected.isNullable})`,
      );
    }
    if (
      expected.columnDefault !== undefined
      && String(meta.columnDefault) !== String(expected.columnDefault)
    ) {
      errors.push(
        `${key}: default ${String(meta.columnDefault)} (esperado ${expected.columnDefault})`,
      );
    }
    if (
      expected.extraIncludes
      && !String(meta.extra ?? '').toUpperCase().includes(expected.extraIncludes)
    ) {
      errors.push(`${key}: EXTRA=${meta.extra ?? ''} não contém ${expected.extraIncludes}`);
    }
    if (
      expected.generationIncludes
      && !String(meta.generationExpression ?? '')
        .toLowerCase()
        .includes(expected.generationIncludes.toLowerCase())
    ) {
      errors.push(`${key}: expressão gerada não contém ${expected.generationIncludes}`);
    }
  }

  const legacyColumns = ['reps', 'weight_kg', 'done']
    .filter((column) => state.columns.has(`workout_entries.${column}`));
  if (legacyColumns.length > 0) {
    errors.push(`colunas legadas ainda presentes: workout_entries.${legacyColumns.join(', ')}`);
  }

  const forbiddenIndexes = [
    'workout_entries.uq_entries_workout_exercise',
    'workouts.uq_workouts_user_date',
  ].filter((key) => state.indexes.has(key));
  if (forbiddenIndexes.length > 0) {
    errors.push(`índices legados ainda presentes: ${forbiddenIndexes.join(', ')}`);
  }

  const forbiddenChecks = [
    'workout_entries.chk_entries_weight',
    'workout_entries.chk_entries_done',
  ].filter((key) => state.constraints.get(key) === 'CHECK');
  if (forbiddenChecks.length > 0) {
    errors.push(`CHECKs legados ainda presentes: ${forbiddenChecks.join(', ')}`);
  }

  for (const expected of DEFINITIVE_INDEXES) {
    const key = `${expected.table}.${expected.name}`;
    const index = state.indexes.get(key);
    if (!index) {
      errors.push(`índice ausente: ${key}`);
      continue;
    }
    if (index.unique !== expected.unique) {
      errors.push(`${key}: unicidade ${index.unique} (esperado ${expected.unique})`);
    }
    if (index.columns.join(',') !== expected.columns.join(',')) {
      errors.push(
        `${key}: colunas (${index.columns.join(', ')}) `
        + `(esperado ${expected.columns.join(', ')})`,
      );
    }
  }

  for (const [table, name] of DEFINITIVE_CHECKS) {
    if (state.constraints.get(`${table}.${name}`) !== 'CHECK') {
      errors.push(`CHECK ausente: ${table}.${name}`);
    }
  }

  for (const [table, name, referencedTable, deleteRule] of DEFINITIVE_FOREIGN_KEYS) {
    const key = `${table}.${name}`;
    const foreignKey = state.foreignKeys.get(key);
    if (!foreignKey) {
      errors.push(`FK ausente: ${key}`);
      continue;
    }
    if (foreignKey.referencedTableName !== referencedTable) {
      errors.push(
        `${key}: referencia ${foreignKey.referencedTableName} (esperado ${referencedTable})`,
      );
    }
    if (foreignKey.deleteRule !== deleteRule) {
      errors.push(`${key}: DELETE_RULE=${foreignKey.deleteRule} (esperado ${deleteRule})`);
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Baseline recusado: schema definitivo divergente:\n- ${errors.join('\n- ')}`,
    );
  }
}

async function runBaseline({ confirmed = false, dryRun = false } = {}) {
  if (!confirmed) {
    throw new Error(
      'Baseline exige --confirm-clean-install. Use apenas em instalação limpa '
      + 'criada por db/init/01-schema.sql.',
    );
  }

  const migrations = await loadMigrations();
  const errors = validateMigrationSet(migrations);
  if (errors.length > 0) throw new Error(errors.join('\n'));

  const connection = await createConnection();
  let locked = false;
  try {
    await acquireLock(connection);
    locked = true;
    await assertMysqlTarget(connection);
    await configureUtcSession(connection);

    const applied = await readApplied(connection);
    if (applied.rows.length > 0) {
      throw new Error('Baseline recusado: schema_migrations já possui registros.');
    }

    await assertDefinitiveSchema(connection);

    if (dryRun) {
      console.log('DRY-RUN do baseline (nenhuma escrita será feita):');
      for (const migration of migrations) console.log(`  REGISTRARIA ${migration.version}`);
      return;
    }

    await ensureSchemaMigrations(connection);
    await connection.beginTransaction();
    try {
      for (const migration of migrations) {
        await connection.query(
          `INSERT INTO schema_migrations (version, name, phase, checksum)
           VALUES (?, ?, ?, ?)`,
          [migration.version, migration.name, migration.phase, migration.checksum],
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    }

    console.log(`Baseline concluído: ${migrations.length} migrations registradas sem executar SQL.`);
  } finally {
    if (locked) await releaseLock(connection);
    await connection.end();
  }
}

function parseArgs(argv) {
  const command = argv[0] === '--help' || argv[0] === '-h'
    ? 'help'
    : argv[0] || 'help';
  const options = {
    phase: null,
    dryRun: false,
    confirmCleanInstall: false,
    confirmTransition: false,
    confirmContraction: false,
    help: false,
  };

  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--confirm-clean-install') {
      options.confirmCleanInstall = true;
    } else if (arg === '--confirm-transition') {
      options.confirmTransition = true;
    } else if (arg === '--confirm-contraction') {
      options.confirmContraction = true;
    } else if (arg.startsWith('--phase=')) {
      options.phase = arg.slice('--phase='.length);
    } else {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }
  }

  return { command, options };
}

async function main() {
  const { command, options } = parseArgs(process.argv.slice(2));
  if (options.help || command === 'help') {
    printHelp();
    return;
  }

  switch (command) {
    case 'list':
      await runList();
      break;
    case 'selftest':
      await runSelftest();
      break;
    case 'status':
      await runStatus(options.phase);
      break;
    case 'up':
      await runUp({
        phaseName: options.phase || 'expansion',
        dryRun: options.dryRun,
        confirmTransition: options.confirmTransition,
        confirmContraction: options.confirmContraction,
      });
      break;
    case 'baseline':
      await runBaseline({
        confirmed: options.confirmCleanInstall,
        dryRun: options.dryRun,
      });
      break;
    default:
      throw new Error(`Comando desconhecido: ${command}. Use --help.`);
  }
}

const isDirectRun = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main().catch((error) => {
    console.error(`[migrations] ${error.message}`);
    process.exitCode = 1;
  });
}
