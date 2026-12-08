/**
 * Conversão de timestamps do MySQL para ISO-8601 UTC.
 *
 * O pool (services/db.js) usa `timezone: 'Z'` + `dateStrings: true`, então os
 * DATETIME chegam como string UTC "YYYY-MM-DD HH:MM:SS.mmm". Aqui apenas
 * anexamos o marcador UTC — nunca reinterpretamos como horário local.
 */
export function toIso(value) {
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }

  const text = String(value).trim();
  if (!text) return null;

  const parsed = new Date(text.includes('T') ? text : `${text.replace(' ', 'T')}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/**
 * DATE do MySQL: com `dateStrings: true` vem como "YYYY-MM-DD"; se vier como
 * Date (driver sem dateStrings), formatamos pelos componentes locais do objeto
 * já resolvido pelo driver.
 */
export function toIsoDate(value) {
  if (value == null) return null;
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}
