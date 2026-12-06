/* Exact SVG paths extracted from muscleIcon() in the V46 source. */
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
  antebraco: "<path d=\"M13.6 3.4 20.2 10a2 2 0 0 1 0 2.8l-6.2 6.2a2 2 0 0 1-2.8 0l-3-3a2 2 0 0 1 0-2.8z\"/><path d=\"m9.2 8.4 4 4M7 10.6l4 4M4.8 12.8l4 4\"/>",
  core: "<rect x=\"7.6\" y=\"4\" width=\"8.8\" height=\"16\" rx=\"4.4\"/><path d=\"M9.6 8.6h4.8M9.6 12h4.8M9.6 15.4h4.8\"/>",
  pescoco: "<path d=\"M14.8 4.4a3.4 3.4 0 1 0-2.1 6.1c.7.4 1.5.4 2.2 0\"/><path d=\"M12.9 10.8 12 14.1c-.3 1.1-1 1.9-2 2.4L6.2 18.4\"/><path d=\"M12.9 10.8c1.7.8 3 2.1 3.7 3.8l1.5 3.5\"/>",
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
  {"name": "Antebraço", "source": "V46:581 (linear)", "apiGroups": ["Antebraço"]},
  {"name": "Core", "source": "V46:581 (linear)", "apiGroups": ["Core", "Abdômen"]},
  {"name": "Pescoço", "source": "V46:581 (linear)", "apiGroups": ["Pescoço"]},
  {"name": "Todos/neutro", "source": "V46:581", "apiGroups": ["fallback"]},
]);
