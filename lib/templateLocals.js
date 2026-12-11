/**
 * Helpers que os templates EJS podem chamar sem receber por parâmetro.
 *
 * Eles chegam às views por dois caminhos complementares:
 *  1. `app.locals` (server.js) — vale para qualquer `res.render`;
 *  2. este bundle, repassado explicitamente por `routes/pages.js` e
 *     `routes/exercises.js` em cada render.
 *
 * O bundle explícito não é redundância: a forma 1 sozinha já produziu HTTP 500
 * na Biblioteca (D38). As partials passaram a chamar `primaryMuscleGroupName()`
 * e o processo — iniciado antes da mudança, sem watcher — servia as partials
 * novas (EJS relê o disco a cada request) com um `app.locals` antigo, onde o
 * helper não existia: `ReferenceError` em `library-exercise-row.ejs:3`.
 *
 * Nada aqui captura exceções: se um helper faltar, o render falha alto, como
 * deve. O que este bundle garante é que a rota entregue o contrato completo,
 * independentemente do estado do processo.
 */
export function templateHelpers(appLocals = {}) {
  return {
    formatNumber: appLocals.formatNumber,
    roleLabel: appLocals.roleLabel,
    muscleIconGroup: appLocals.muscleIconGroup,
    primaryMuscleGroupName: appLocals.primaryMuscleGroupName,
  };
}
