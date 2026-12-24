// Fechas en hora local. Se suman días con setDate (no con milisegundos)
// para que un cambio de horario nunca corra una nota de día.

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const dos = (n) => String(n).padStart(2, '0');

export function inicioDia(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function sumarDias(ts, dias) {
  const d = new Date(ts);
  d.setDate(d.getDate() + dias);
  return d.getTime();
}

/** La semana va de lunes a domingo: el domingo cierra, no abre. */
export function inicioSemana(ts) {
  const d = new Date(inicioDia(ts));
  return sumarDias(d.getTime(), -((d.getDay() + 6) % 7));
}

/** Mismo día del mes anterior; si no existe (31 de febrero), el último de ese mes. */
export function haceUnMes(ts) {
  const d = new Date(ts);
  const dia = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dia, ultimo));
  return d.getTime();
}

export const esDomingo = (ts) => new Date(ts).getDay() === 0;

/** 2026-12-23 */
export function claveDia(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** Convierte 2026-12-23 en la medianoche local de ese día, o null. */
export function desdeClave(clave) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clave ?? '');
  if (!m) return null;
  const ts = new Date(+m[1], +m[2] - 1, +m[3]).getTime();
  return claveDia(ts) === clave ? ts : null;
}

/** 14:05 */
export function hora(ts) {
  const d = new Date(ts);
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

/** «Hoy», «Ayer», «lunes 3 de junio» o «3 de junio de 2025» */
export function nombreDia(ts, ahora = Date.now()) {
  const d = new Date(ts);
  const hoy = inicioDia(ahora);
  const dia = inicioDia(ts);
  if (dia === hoy) return 'Hoy';
  if (dia === sumarDias(hoy, -1)) return 'Ayer';
  const base = `${d.getDate()} de ${MESES[d.getMonth()]}`;
  return d.getFullYear() === new Date(ahora).getFullYear()
    ? `${DIAS[d.getDay()]} ${base}`
    : `${base} de ${d.getFullYear()}`;
}

/** «21 al 27 de diciembre» o «28 de diciembre al 3 de enero» */
export function rangoSemana(inicio) {
  const a = new Date(inicio);
  const b = new Date(sumarDias(inicio, 6));
  const fin = `${b.getDate()} de ${MESES[b.getMonth()]}`;
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} al ${fin}`
    : `${a.getDate()} de ${MESES[a.getMonth()]} al ${fin}`;
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/** «hace 4 meses», contado en días y meses de calendario. */
export function haceCuanto(ts, ahora = Date.now()) {
  const dias = Math.round((inicioDia(ahora) - inicioDia(ts)) / 86400000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 14) return `hace ${dias} días`;
  const a = new Date(ts);
  const b = new Date(ahora);
  let meses = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (b.getDate() < a.getDate()) meses -= 1;
  if (meses < 1) return `hace ${plural(Math.floor(dias / 7), 'semana', 'semanas')}`;
  if (meses < 12) return `hace ${plural(meses, 'mes', 'meses')}`;
  return `hace ${plural(Math.floor(meses / 12), 'año', 'años')}`;
}
