/**
 * Listas de colunas reutilizadas pelos serviços da Fase 5A.1.
 *
 * Mantidas em um único lugar para evitar divergência entre SELECTs (sessões,
 * entradas e séries) e para deixar explícito que não dependemos de `SELECT *`.
 */
export const SESSION_COLUMNS = `
  w.id, w.user_id, w.routine_id, w.workout_date, w.sequence_in_day,
  w.name, w.status, w.scheduled_start_at, w.started_at, w.finished_at,
  w.paused_at, w.paused_seconds, w.duration_seconds, w.notes,
  w.created_at, w.updated_at
`;

export const ENTRY_COLUMNS = `
  e.id, e.workout_id, e.exercise_id, e.exercise_name, e.position,
  e.notes, e.created_at, e.updated_at, w.workout_date
`;

export const SET_COLUMNS = `
  s.id, s.workout_entry_id, s.set_number, s.planned_reps_min, s.planned_reps_max,
  s.planned_weight_kg, s.actual_reps, s.actual_weight_kg, s.completed,
  s.completed_at, s.notes, s.created_at, s.updated_at
`;
