// Lo que se puede hacer con una nota o con varias. Siempre igual: se escribe todo de una
// vez, se confirma cuando el disco terminó y se puede deshacer.
import * as almacen from './almacen.js';
import { avisar, confirmar, guardando } from './avisos.js';
import { elegirConexiones } from './conectar.js';
import { cambiarEtiqueta, sinEtiqueta, tiene } from './etiquetas.js';
import { cuandoVuelve } from './fechas.js';
import { fundir, relevar } from './lazos.js';
import { cambiosListo, cambiosVuelta, conEtiquetas, esReflexion, grupoDe, textoEnGrupo } from './notas.js';
import { elegirDia, pedirNombre } from './ui.js';

const plural = (n, una, varias) => `${n} ${n === 1 ? una : varias}`;

/** Cambia las notas y confirma. Devuelve lo hecho, o undefined si no se guardó. */
const aplicar = guardando(async (ids, cambios, decir, opciones) => {
  const hechos = await almacen.cambiarVarias(ids, cambios);
  if (!hechos.length) avisar(ids.length === 1 && !almacen.obtener(ids[0]) ? 'Esa nota ya no existe' : 'Ya estaba así: no había nada que cambiar', null, 3000);
  else confirmar(decir(hechos.length), () => almacen.deshacer(hechos), opciones);
  return hechos;
});

const DICHO = {
  abierta: ['Guardada como abierta', 'guardadas como abiertas'],
  retomar: ['Guardada para retomar', 'guardadas para retomar'],
  resuelta: ['Guardada como resuelta', 'guardadas como resueltas'],
};
/** El estado es solo de las reflexiones: las simples notas que vengan en el grupo no se tocan. */
export function ponerEstado(ids, estado) {
  const simples = ids.filter((id) => { const n = almacen.obtener(id); return n && !esReflexion(n); }).length;
  return aplicar(ids, (n) => esReflexion(n) && { estado }, (cuantas) => (ids.length === 1 ? DICHO[estado][0]
    : `${plural(cuantas, 'reflexión', 'reflexiones')} ${cuantas === 1 ? DICHO[estado][0].toLowerCase() : DICHO[estado][1]}${simples ? `. ${plural(simples, 'simple nota no lleva', 'simples notas no llevan')} estado` : ''}`));
}

/** Pasa notas a Reflexiones o a Notas y datos. El estado guardado se conserva siempre. */
export const ponerGrupo = (ids, grupo) => aplicar(ids, (n) => grupoDe(n) !== grupo && { texto: textoEnGrupo(n.texto, grupo, n.adjuntos.length > 0) },
  (cuantas) => {
    const destino = grupo === 'reflexion' ? 'Reflexiones' : 'Notas y datos';
    return ids.length === 1 ? `Guardada en ${destino}` : `${plural(cuantas, 'nota guardada', 'notas guardadas')} en ${destino}`;
  });

export function ponerEtiquetas(ids, { poner, quitar }) {
  const dichas = [poner.length && `con ${poner.map((e) => `#${e}`).join(' ')}`, quitar.length && `sin ${quitar.map((e) => `#${e}`).join(' ')}`].filter(Boolean).join(', ');
  return aplicar(ids, (n) => ({ texto: conEtiquetas(quitar.reduce((t, e) => sinEtiqueta(t, e, n.adjuntos.length > 0), n.texto), poner) }),
    (cuantas) => `${plural(cuantas, 'nota guardada', 'notas guardadas')} ${dichas}`);
}

export const tirar = (ids, opciones) => aplicar(ids, (n) => !n.borrada && { borrada: Date.now() },
  (cuantas) => (ids.length === 1 ? 'En la papelera' : `${plural(cuantas, 'nota', 'notas')} en la papelera`), opciones);

export const recuperar = (ids, opciones) => aplicar(ids, { borrada: null },
  (cuantas) => (ids.length === 1 ? 'Recuperada' : `${plural(cuantas, 'nota recuperada', 'notas recuperadas')}`), opciones);

/** «Listo» en lo que volvió hoy: resuelve la reflexión, o deja de traer la simple nota. */
export const darPorListo = (id) => aplicar([id], cambiosListo, () => (esReflexion(almacen.obtener(id)) ? 'Guardada como resuelta' : 'Lista: ya no vuelve'));

/** Elige (o quita) el día en que una nota guardada vuelve. */
export async function programar(id) {
  const dia = await elegirDia(almacen.obtener(id)?.vuelve);
  if (dia === null) return undefined;
  return aplicar([id], (n) => cambiosVuelta(n, dia), () => (dia ? `Guardado. Vuelve ${cuandoVuelve(dia)}` : 'Guardado. Ya no vuelve sola'));
}

/** Cambia el nombre de una etiqueta en todas las notas que la tienen. Devuelve el nuevo, o undefined. */
export async function renombrarEtiqueta(etiqueta) {
  const ids = almacen.vivas().filter((n) => tiene(n, etiqueta)).map((n) => n.id);
  const nueva = await pedirNombre(etiqueta, ids.length);
  if (!nueva) return undefined;
  const hechos = await aplicar(ids, (n) => ({ texto: cambiarEtiqueta(n.texto, etiqueta, nueva) }),
    (cuantas) => `#${etiqueta} ahora es #${nueva} en ${plural(cuantas, 'nota', 'notas')}`);
  return hechos && nueva;
}

// --- Conexiones ---
const MUCHAS = 20; // conectar más notas todas con todas ya no dice nada
const mas = (n, ids) => [...new Set([...(n.conexiones ?? []), ...ids])].filter((x) => x !== n.id);
const menos = (n, ids) => n.conexiones?.filter((x) => !ids.includes(x));

/** Conecta y desconecta una nota con otras. Cada pareja se escribe en las dos. */
export const cambiarConexiones = (id, { poner = [], quitar = [] }) => aplicar([id, ...poner, ...quitar], (n) => {
  if (n.id === id) return { conexiones: mas({ ...n, conexiones: menos(n, quitar) }, poner) };
  if (poner.includes(n.id)) return { conexiones: mas(n, [id]) };
  return n.conexiones && { conexiones: menos(n, [id]) };
}, () => (poner.length ? `Guardado: conectada con ${plural(poner.length, 'nota más', 'notas más')}` : 'Guardado: ya no están conectadas'));

export async function conectar(id) {
  const cambios = await elegirConexiones(id);
  return cambios && cambiarConexiones(id, cambios);
}

export async function conectarEntreSi(ids) {
  if (ids.length > MUCHAS) { avisar(`Conectar ${ids.length} notas entre sí las enredaría. Elige hasta ${MUCHAS}, o ponles una etiqueta.`, null, 7000); return undefined; }
  return aplicar(ids, (n) => ({ conexiones: mas(n, ids) }), () => `${ids.length} notas conectadas entre sí`);
}

/** Quita los lazos que haya entre las notas elegidas: conexiones e hilo. */
export const desconectarEntreSi = (ids) => aplicar(ids, (n) => ({ ...(n.conexiones ? { conexiones: menos(n, ids) } : {}), ...(ids.includes(n.continua) ? { continua: null } : {}) }),
  () => 'Guardado: ya no están conectadas entre sí');

/** La nota deja de continuar a la anterior; lo que sigue después de ella se va con ella. */
export const separarDelHilo = (id) => aplicar([id], { continua: null }, () => 'Guardado: ya no continúa a la anterior');

/**
 * Une varias en una sola. Queda la más vieja con todo el texto, las fotos, las etiquetas y los
 * lazos; las otras van a la papelera, así que nada se pierde aunque no se deshaga.
 */
export function unirNotas(ids) {
  const [queda, ...idas] = ids.map(almacen.obtener).filter(Boolean).sort((a, b) => a.creada - b.creada).map((n) => n.id);
  const fuera = new Set(idas);
  const apuntan = almacen.todas().filter((n) => n.id !== queda && !fuera.has(n.id) && (fuera.has(n.continua) || n.conexiones?.some((x) => fuera.has(x)))).map((n) => n.id);
  // La que queda se escribe al final, con lo que el disco dijo de las otras y no con una copia vieja.
  const leidas = new Map();
  const ahora = Date.now();
  return aplicar([...idas, ...apuntan, queda], (n) => {
    if (fuera.has(n.id)) { leidas.set(n.id, n); return { borrada: ahora }; }
    if (n.id !== queda) return relevar(n, fuera, queda);
    return fundir([n, ...idas.map((id) => leidas.get(id)).filter(Boolean)]);
  }, () => `${ids.length} notas unidas en una. Las otras quedan en la papelera`, { ms: 8000 });
}
