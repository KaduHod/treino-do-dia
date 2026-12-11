/**
 * Interruptores de compatibilidade controlados por código (não por .env).
 *
 * A Fase 5A.1 entrega serviços e rotas novas. A ativação do caminho
 * multi-sessão é COORDENADA e acontece nesta ordem (D24):
 *
 *   1. escritores legados parados;
 *   2. backup novo verificado;
 *   3. `transition/1001`–`1003` executadas (identidades por id + position NOT NULL);
 *   4. `multiSessionWorkouts = true` neste arquivo (troca os caminhos de escrita);
 *   5. UI da 5A.2 (D12).
 *
 * A contração `contraction/2001` NÃO é pré-requisito da ativação: ela remove
 * `reps`/`weight_kg`/`done` depois que a Fase 5B estiver validada. O flag foi
 * ativado na 5A.2.2B, depois de `1001`–`1003` e da validação estrutural; o
 * caminho legado permanece no código apenas para o histórico da migração.
 *
 * Exclusividade dos caminhos de escrita: com o flag ativo, `server.js` deixa de
 * montar `routes/workouts.js` e passa a montar `routes/sessions.js`; além disso,
 * `workoutStore.js`, a guarda de `routes/workouts.js` e `scripts/import-workouts.js`
 * recusam qualquer escrita por data/exercise_id. Leituras legadas
 * (`workoutStore.getDay` via `dashboard.js`) continuam permitidas até a 5A.2.
 */
import { featureDisabled, legacyWriteDisabled } from './errors.js';

export const FEATURE_MULTI_SESSION = 'multiSessionWorkouts';

export const FEATURES = Object.freeze({
  [FEATURE_MULTI_SESSION]: true,
});

export function isFeatureEnabled(name, features = FEATURES) {
  return features[name] === true;
}

export function assertFeatureEnabled(name, features = FEATURES) {
  if (!isFeatureEnabled(name, features)) throw featureDisabled(name);
  return true;
}

/**
 * Escrita legada permitida apenas com o modelo multi-sessão desligado.
 * `features` é injetável para testes sem alterar o objeto congelado global.
 */
export function legacyWritesAllowed(features = FEATURES) {
  return !isFeatureEnabled(FEATURE_MULTI_SESSION, features);
}

export function assertLegacyWritesAllowed(features = FEATURES) {
  if (!legacyWritesAllowed(features)) throw legacyWriteDisabled();
  return true;
}

/**
 * Guarda de rota legada. Mesmo que `routes/workouts.js` seja montado por
 * engano com o flag ativo, nenhuma escrita por data/exercise_id passa.
 */
export function legacyWriteGuard(featuresProvider = () => FEATURES) {
  return (req, res, next) => {
    if (legacyWritesAllowed(featuresProvider())) return next();
    res.status(409).type('text/plain').send(
      'Escrita legada por data/exercise_id está desativada. Use a API de sessões (/api).',
    );
    return undefined;
  };
}
