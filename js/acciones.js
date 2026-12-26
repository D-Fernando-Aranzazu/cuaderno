// Lo que se puede hacer con una nota o con varias. Siempre igual: se escribe todo de una
// vez, se confirma cuando el disco terminó y se puede deshacer.
import * as almacen from './almacen.js';
import { avisar, confirmar, guardando } from './avisos.js';
import { sinEtiqueta } from './etiquetas.js';
import { cuandoVuelve } from './fechas.js';
import { cambiosListo, cambiosVuelta, conEtiquetas, esReflexion, grupoDe, textoEnGrupo } from './notas.js';
import { elegirDia } from './ui.js';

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
