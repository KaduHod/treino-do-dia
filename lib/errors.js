/**
 * Erros de aplicação com status HTTP e código estável.
 *
 * Usado pela camada nova (Fase 5A.1) para que rotas REST respondam JSON
 * previsível sem depender do handler global de páginas HTML.
 */
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

export function badRequest(message, details) {
  return new AppError(400, 'VALIDATION_ERROR', message, details);
}

export function notFound(message = 'Recurso não encontrado.', details) {
  return new AppError(404, 'NOT_FOUND', message, details);
}

export function conflict(message, details) {
  return new AppError(409, 'CONFLICT', message, details);
}

export function unprocessable(message, details) {
  return new AppError(422, 'BUSINESS_RULE_VIOLATION', message, details);
}

export function featureDisabled(feature) {
  return new AppError(503, 'FEATURE_DISABLED', `Recurso desativado: ${feature}.`, { feature });
}

/**
 * Caminho de escrita legado (por data/exercise_id) recusado porque o modelo
 * multi-sessão está ativo. Não é erro interno: a rota/serviço antigo está
 * permanentemente desligado nesse modo (Fase 5A.1, revisão técnica).
 */
export function legacyWriteDisabled(
  message = 'Escrita legada por data/exercise_id está desativada enquanto multiSessionWorkouts estiver ativo.',
) {
  return new AppError(409, 'LEGACY_WRITE_DISABLED', message);
}

/** Conflito de concorrência (deadlock ou lock wait timeout) já traduzido para o cliente. */
export function concurrencyConflict(details) {
  return new AppError(
    409,
    'CONCURRENCY_CONFLICT',
    'Outra operação concorrente modificou este registro. Tente novamente.',
    details,
  );
}

/**
 * O dia era vazio quando o fluxo começou, mas outra requisição criou a primeira
 * sessão antes do lock do usuário. O cliente deve atualizar a tela e deixar o
 * usuário escolher a sessão, nunca acrescentar o exercício silenciosamente.
 */
export function firstSessionAlreadyExists(details) {
  return new AppError(
    409,
    'FIRST_SESSION_ALREADY_EXISTS',
    'Outro treino já foi criado para este dia. Atualize a tela e escolha o treino desejado.',
    details,
  );
}

/**
 * Sessão adicional sem exercício só é permitida quando o dia já tem a primeira
 * sessão. Dia vazio precisa nascer pelo fluxo atômico com a primeira entrada.
 */
export function firstSessionRequired(details) {
  return new AppError(
    409,
    'FIRST_SESSION_REQUIRED',
    'O primeiro treino do dia precisa ser criado junto com o primeiro exercício.',
    details,
  );
}

/**
 * Já existe uma sessão `in_progress` para o usuário (Fase 5B.1).
 *
 * O banco garante no máximo uma via `uq_workouts_active_user`; a API antecipa a
 * checagem dentro da transação para responder 409 com o id da sessão que está
 * em andamento (`activeSessionId`), permitindo que a UI ofereça retomar ou
 * finalizar o treino atual em vez de mostrar um erro genérico.
 */
export function sessionAlreadyActive(details) {
  return new AppError(
    409,
    'SESSION_ALREADY_ACTIVE',
    'Já existe um treino em andamento. Finalize ou pause o treino atual antes de iniciar outro.',
    details,
  );
}

/** Catálogo externo indisponível (API Go fora do ar, timeout ou resposta inválida). */
export function catalogUnavailable(message = 'Catálogo de exercícios indisponível. Tente novamente.') {
  return new AppError(502, 'CATALOG_UNAVAILABLE', message);
}
