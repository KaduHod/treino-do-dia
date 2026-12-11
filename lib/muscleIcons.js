/* Base SVG paths from the V46 source; forearm, core and neck were revised in
 * 5A.2.2B as simplified anatomical drawings with the same 24×24 grid, stroke
 * width and `currentColor` behavior as the approved icons.
 * Forearm (open hand + elongated forearm) and neck (head, neck, shoulders with
 * cervical highlight) were redrawn again in 5B.1 for legibility at card size. */
const TORSO = "<path d=\"M12 7.5c-1.7 0-3.3-.7-4.3-1.5L4.5 8.3l-1 5.2 2.7.8 1-3.1.9 5.4-.7 4.1h9.2l-.7-4.1.9-5.4 1 3.1 2.7-.8-1-5.2L16.3 6c-1 .8-2.6 1.5-4.3 1.5Z\"/><path d=\"M12 8v11M8.2 15.5h7.6\"/>";
const NECK = "<path d=\"M9.5 5.5V3.7a2.5 2.5 0 0 1 5 0v1.8\"/>";
const NEUTRAL = "<path d=\"M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12\"/>";

const ICON_CONTENT = Object.freeze({
  peitoral: `${NECK}${TORSO}<path class="muscle-fill" d="M8 8.7c1.4.2 2.5.8 3.2 1.8v2.4c-1.6.4-3.1-.2-4-1.3zm8 0c-1.4.2-2.5.8-3.2 1.8v2.4c1.6.4 3.1-.2 4-1.3z"/>`,
  costas: `${NECK}${TORSO}<path class="muscle-fill" d="m8.1 8.5 3.1 1.7v5.7l-2.7-2.2zm7.8 0-3.1 1.7v5.7l2.7-2.2z"/>`,
  ombros: `${NECK}${TORSO}<path class="muscle-fill" d="m7.5 6.5-3 2-.6 3.2 2.4.7 2.4-3.7zm9 0 3 2 .6 3.2-2.4.7-2.4-3.7z"/>`,
  pernas: "<path d=\"M7 3h10l1.5 6-1.5 5.3.7 6.7h-4l-1.5-7.4L12 10l-.2 3.6L10.3 21h-4l.7-6.7L5.5 9z\"/><path class=\"muscle-fill\" d=\"M7.4 6.5h3.7L10 13.3l-2.2 2.4L7 10zm5.5 0h3.7L17 10l-.8 5.7-2.2-2.4z\"/>",
  biceps: "<path d=\"M4 18c1.3-2 2-4 2.2-6.4L7 5l3-2 3 1.5-1.7 3.3-1.8.2.3 4c2.3-2.5 5.6-3 8.2-1.1 2.4 1.8 2.8 4.6 1.6 6.8-3.4 3.5-10.8 4.1-15.6.3Z\"/><path class=\"muscle-fill\" d=\"M11 13.2c2-2 5.3-2.2 7.2.1.9 1.3.6 2.9-.7 3.8-2.1 1.2-4.5.6-6.5-.5Z\"/>",
  triceps: "<path d=\"M7 3c3-.7 5.6 1.1 5.9 4.2l.2 5.1 6.7 4.1-1.7 3.8-9.5-4.5L5 8.4C4 6.1 5 4 7 3Z\"/><path class=\"muscle-fill\" d=\"M6.9 5.2c1.6-.7 3.6.4 3.8 2.4l.4 5-2.7-1.1L6 7.6Z\"/>",
  gluteos: "<path d=\"M7.2 3h9.6l1.5 5.8c2.4 3.1 1.9 6.5.1 8.1L17 21h-4l-1-4-1 4H7l-1.4-4.1C3.8 15.3 3.3 11.9 5.7 8.8z\"/><path class=\"muscle-fill\" d=\"M11.2 9.4c-3-2.2-6.1.1-5.6 3.3.5 3.1 4.3 3.8 5.6 1.4zm1.6 0c3-2.2 6.1.1 5.6 3.3-.5 3.1-4.3 3.8-5.6 1.4z\"/>",
  antebraco: `<path d="M9.2 21Q9.4 17.2 9.3 13.8Q8.2 12.4 8 10.6V8.4c2.7-1 5.3-1 8 0v2.2q-.2 1.8-1.3 3.2-.1 3.4.1 7.2z"/>
    <path d="M9.5 8.1 9.3 3.6"/>
    <path d="M12 7.7V2.2"/>
    <path d="M14.7 8.1 14.9 3.8"/>
    <path d="M8.2 11 5.4 8.8"/>
    <path d="M12 14.6V21"/>
    <path class="muscle-fill" d="M10.3 14.8 9.7 20.6h2.1v-5.8z"/>
    <path class="muscle-fill" d="M13.7 14.8 14.3 20.6h-2.1v-5.8z"/>`,
  core: `<path d="M8.2 2.8 12 4.2l3.8-1.4 3.4 2.1-1.2 4.5 1 4.8-1.5 8.2c-1.8.7-3.8 1-5.5 1s-3.7-.3-5.5-1L5 14.2l1-4.8-1.2-4.5z"/>
    <path class="muscle-fill" d="M9.1 10.2c1.8.4 3.8.4 5.8 0l.4 2.3c-2.1.5-4.3.5-6.6 0zm0 3.1c1.8.4 3.8.4 5.8 0l.4 2.3c-2.1.5-4.3.5-6.6 0zm0 3.1c1.8.4 3.8.4 5.8 0l.3 2.3c-2 .5-4.2.5-6.4 0z"/>
    <path class="muscle-fill" d="M7.1 12.1c-.9 1-1.3 2.4-1 3.7l1.1 4.4 1.6-.6-.8-7.2zm9.8 0c.9 1 1.3 2.4 1 3.7l-1.1 4.4-1.6-.6.8-7.2z"/>
    <path d="M12 9.7v8.7M6.5 8.2c1.5 1.4 3.3 2.1 5.5 2.1s4-.7 5.5-2.1"/>`,
  pescoco: `<circle cx="12" cy="4.4" r="2.8"/>
    <path d="M10.4 7.2v3.4c0 .9.2 1.7.6 2.4"/>
    <path d="M13.6 7.2v3.4c0 .9-.2 1.7-.6 2.4"/>
    <path d="M4.3 20.9c1.1-3.9 4.1-6.5 7.7-6.5s6.6 2.6 7.7 6.5"/>
    <path d="M10.9 12.9 8.4 16.2"/>
    <path d="M13.1 12.9 15.6 16.2"/>
    <path class="muscle-fill" d="M10.4 7.4v3.2c0 1 .2 1.9.7 2.7l.9 1.3.9-1.3c.5-.8.7-1.7.7-2.7V7.4z"/>`,
});

const API_GROUP_TO_ICON = new Map([
  ['peitoral','peitoral'], ['costas','costas'], ['ombros','ombros'], ['deltoide','ombros'],
  ['bíceps','biceps'], ['biceps','biceps'], ['tríceps','triceps'], ['triceps','triceps'],
  ['glúteos','gluteos'], ['gluteos','gluteos'], ['quadríceps','pernas'], ['quadriceps','pernas'],
  ['isquiotibiais','pernas'], ['panturrilha','pernas'], ['quadril','pernas'],
  ['antebraço','antebraco'], ['antebraco','antebraco'],
  ['core','core'], ['abdômen','core'], ['abdomen','core'], ['abdominal','core'],
  ['pescoço','pescoco'], ['pescoco','pescoco'],
]);

function normalizeGroup(value) { return String(value ?? '').trim().toLocaleLowerCase('pt-BR').normalize('NFC'); }

export function muscleIconGroup(value) { return API_GROUP_TO_ICON.get(normalizeGroup(value)) ?? ''; }

/**
 * Grupo que deve gerar o ícone "principal" de um exercício/entrada.
 *
 * Regra (correção da Biblioteca): `primaryGroup` manda. `groups[0]` só é usado
 * quando o principal está ausente OU não tem ícone mapeado — fallback coerente,
 * nunca trocando um principal mapeável por um secundário só porque ele vem
 * primeiro na lista. Os grupos secundários continuam intactos nas listas/chips;
 * aqui só se escolhe qual desenho representa o exercício.
 * Devolve `''` quando nada é mapeável (o partial cai no ícone neutro).
 */
export function primaryMuscleGroupName(exercise) {
  const groups = Array.isArray(exercise?.groups) ? exercise.groups : [];
  const candidates = [exercise?.primaryGroup, ...groups].filter(
    (name) => typeof name === 'string' && name.trim() !== '',
  );
  return candidates.find((name) => muscleIconGroup(name)) ?? '';
}

export function muscleIconMarkup(group, className = 'prumo-muscle-icon') {
  const icon=API_GROUP_TO_ICON.get(normalizeGroup(group));
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">${icon ? ICON_CONTENT[icon] : NEUTRAL}</svg>`;
}

export function groupsWithIcons(groups=[]) { return groups.map(name=>({name,icon:muscleIconGroup(name),primary:false})); }

export const muscleIconInventory=Object.freeze([
  {"name": "Peitoral", "source": "V46:574", "apiGroups": ["Peitoral"]},
  {"name": "Costas", "source": "V46:575", "apiGroups": ["Costas"]},
  {"name": "Ombros", "source": "V46:576", "apiGroups": ["Ombros", "Deltoide"]},
  {"name": "Pernas", "source": "V46:577", "apiGroups": ["Quadríceps", "Isquiotibiais", "Panturrilha", "Quadril"]},
  {"name": "Bíceps", "source": "V46:578", "apiGroups": ["Bíceps"]},
  {"name": "Tríceps", "source": "V46:579", "apiGroups": ["Tríceps"]},
  {"name": "Glúteos", "source": "V46:580", "apiGroups": ["Glúteos"]},
  {"name": "Antebraço", "source": "5A.2.2B (anatomical revision)", "apiGroups": ["Antebraço"]},
  {"name": "Core", "source": "5A.2.2B (anatomical revision)", "apiGroups": ["Core", "Abdômen"]},
  {"name": "Pescoço", "source": "5A.2.2B (anatomical revision)", "apiGroups": ["Pescoço"]},
  {"name": "Todos/neutro", "source": "V46:581", "apiGroups": ["fallback"]},
]);
