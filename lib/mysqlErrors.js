/**
 * Tradução de erros de escrita do MySQL em respostas de domínio.
 *
 * A camada nova nunca deve devolver 500 para situações previsíveis de
 * concorrência:
 * - 1062 (ER_DUP_ENTRY)         → 409 CONFLICT com mensagem do recurso;
 * - 1205 (ER_LOCK_WAIT_TIMEOUT) → 409 CONCURRENCY_CONFLICT (tentar de novo);
 * - 1213 (ER_LOCK_DEADLOCK)     → 409 CONCURRENCY_CONFLICT (tentar de novo).
 */
import { AppError, conflict, concurrencyConflict } from './errors.js';

export function isDuplicateKey(error) {
  return Boolean(error) && (error.errno === 1062 || error.code === 'ER_DUP_ENTRY');
}

export function isLockConflict(error) {
  if (!error) return false;
  return (
    error.errno === 1205 ||
    error.errno === 1213 ||
    error.code === 'ER_LOCK_WAIT_TIMEOUT' ||
    error.code === 'ER_LOCK_DEADLOCK'
  );
}

/**
 * Converte um erro de escrita em AppError, ou devolve o próprio erro quando não
 * é um caso de concorrência conhecido. `AppError` nunca é remapeado.
 */
export function translateWriteError(error, { duplicateMessage = null } = {}) {
  if (!error || error instanceof AppError) return null;
  if (isDuplicateKey(error) && duplicateMessage) return conflict(duplicateMessage);
  if (isLockConflict(error)) {
    return concurrencyConflict({ errno: typeof error.errno === 'number' ? error.errno : null });
  }
  return null;
}
