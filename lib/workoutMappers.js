/**
 * Mapeamento de linhas do MySQL (snake_case) para objetos de domínio
 * (camelCase) usados pelos serviços e pelas rotas REST.
 *
 * DECIMAL vem como string no mysql2; convertemos para Number aqui. Campos
 * ausentes/`NULL` permanecem `null` (nunca viram 0 silenciosamente), seguindo
 * a semântica: NULL = desconhecido, 0 kg = peso corporal.
 */
import { toIso, toIsoDate } from './timestamps.js';

function toNumberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toIntOrNull(value) {
  const n = toNumberOrNull(value);
  return n === null ? null : Math.trunc(n);
}

export function mapSessionRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    routineId: toIntOrNull(row.routine_id),
    date: toIsoDate(row.workout_date),
    sequenceInDay: Number(row.sequence_in_day),
    name: row.name ?? '',
    status: row.status,
    scheduledStartAt: toIso(row.scheduled_start_at),
    startedAt: toIso(row.started_at),
    finishedAt: toIso(row.finished_at),
    pausedAt: toIso(row.paused_at),
    pausedSeconds: Number(row.paused_seconds ?? 0),
    durationSeconds: toIntOrNull(row.duration_seconds),
    notes: row.notes ?? null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export function mapEntryRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    workoutId: Number(row.workout_id),
    exerciseId: Number(row.exercise_id),
    exerciseName: row.exercise_name ?? '',
    position: toIntOrNull(row.position),
    notes: row.notes ?? null,
    // Data da sessão quando a consulta inclui `w.workout_date`. É usada pelo
    // evento de mutação para amarrar a resposta ao dia de origem; nunca é
    // inferida da URL atual do navegador.
    date: toIsoDate(row.workout_date),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export function mapSetRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    workoutEntryId: Number(row.workout_entry_id),
    setNumber: Number(row.set_number),
    plannedRepsMin: toIntOrNull(row.planned_reps_min),
    plannedRepsMax: toIntOrNull(row.planned_reps_max),
    plannedWeightKg: toNumberOrNull(row.planned_weight_kg),
    actualReps: toIntOrNull(row.actual_reps),
    actualWeightKg: toNumberOrNull(row.actual_weight_kg),
    completed: row.completed === true || Number(row.completed) === 1,
    completedAt: toIso(row.completed_at),
    notes: row.notes ?? null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
