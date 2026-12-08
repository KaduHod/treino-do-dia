/**
 * Fixtures de linhas no formato do MySQL (snake_case, dateStrings).
 */
export const USER_ID = 7;

export function sessionRow(overrides = {}) {
  return {
    id: 1,
    user_id: USER_ID,
    routine_id: null,
    workout_date: '2026-12-06',
    sequence_in_day: 1,
    name: '',
    status: 'planned',
    scheduled_start_at: null,
    started_at: null,
    finished_at: null,
    paused_at: null,
    paused_seconds: 0,
    duration_seconds: null,
    notes: null,
    created_at: '2026-12-06 10:00:00.000',
    updated_at: '2026-12-06 10:00:00.000',
    ...overrides,
  };
}

export function entryRow(overrides = {}) {
  return {
    id: 10,
    workout_id: 1,
    exercise_id: 12,
    exercise_name: 'Supino reto',
    position: 1,
    notes: null,
    workout_date: '2026-12-06',
    created_at: '2026-12-06 10:05:00.000',
    updated_at: '2026-12-06 10:05:00.000',
    ...overrides,
  };
}

export function setRow(overrides = {}) {
  return {
    id: 100,
    workout_entry_id: 10,
    set_number: 1,
    planned_reps_min: 8,
    planned_reps_max: 10,
    planned_weight_kg: '20.00',
    actual_reps: null,
    actual_weight_kg: null,
    completed: 0,
    completed_at: null,
    notes: null,
    created_at: '2026-12-06 10:06:00.000',
    updated_at: '2026-12-06 10:06:00.000',
    ...overrides,
  };
}
