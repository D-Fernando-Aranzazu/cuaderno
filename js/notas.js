// Forma de una nota, sus dos grupos y sus estados. Es el único sitio donde se crea una.
import { extraer, sinEtiqueta, tiene } from './etiquetas.js';
import { sinCasillas } from './tareas.js';

export const ESTADOS = {
  abierta: 'Abierta',
  retomar: 'Para retomar',
  resuelta: 'Resuelta',
};
export const ORDEN_ESTADOS = Object.keys(ESTADOS);

// Dos grupos. Una reflexión lleva la etiqueta #reflexion y tiene estado: es algo que se
// retoma. Todo lo demás es una simple nota o un dato: se guarda, se busca y ya. Si una simple
// nota tenía un estado de antes, se conserva en los datos, pero no se muestra ni cuenta.
export const REFLEXION = 'reflexion';
export const GRUPOS = { reflexion: 'Reflexiones', nota: 'Notas y datos' };
export const esReflexion = (n) => tiene(n, REFLEXION);
export const grupoDe = (n) => (esReflexion(n) ? 'reflexion' : 'nota');
/** Texto de la nota al pasarla de un grupo al otro. */
export const textoEnGrupo = (texto, grupo, puedeVaciar) => (grupo === 'reflexion' ? conEtiquetas(texto, [REFLEXION]) : sinEtiqueta(texto, REFLEXION, puedeVaciar));

export function crearNota(texto, extra = {}) {
  const ahora = Date.now();
  return {
    id: globalThis.crypto.randomUUID(),
    texto,
    etiquetas: extraer(texto),
    estado: 'abierta',
    creada: ahora,
    modificada: ahora,
    origen: 'app',
    adjuntos: [], // fotos y audios: { id, tipo, mime, … }; el contenido va aparte
    fijada: false,
    continua: null, // id de la nota de la que nace esta
    conexiones: [], // ids de notas relacionadas; cada pareja se guarda en las dos
    vuelve: null, // día en que debe reaparecer en Escribir: «2026-12-27»
    borrada: null, // fecha en que fue a la papelera
    ...extra,
  };
}

/** Añade etiquetas al final del texto, sin repetir las que ya están. */
export function conEtiquetas(texto, nuevas) {
  const faltan = extraer(nuevas.map((n) => `#${n.replace(/^#/, '')}`).join(' '))
    .filter((e) => !extraer(texto).includes(e));
  return faltan.length ? `${texto.trimEnd()} ${faltan.map((e) => `#${e}`).join(' ')}`.trimStart() : texto;
}

/**
 * Completa las notas guardadas por versiones anteriores, que no tenían estos campos. Las
 * `conexiones` se dejan sin poner: así se sabe que la nota nunca las tuvo y puede recibir
 * las de una copia aunque aquí se haya editado después.
 */
export const alDia = (n) => ({ ...n, adjuntos: n.adjuntos ?? [], fijada: n.fijada ?? false, vuelve: n.vuelve ?? null });

/**
 * ¿Tiene un día pendiente para volver? Resolverla o tirarla lo cancela. En las simples notas se
 * mira también el estado que ya no se ve: así no reaparece lo que se dio por hecho en la 2.3.
 */
export const porVolver = (n) => Boolean(n.vuelve) && n.estado !== 'resuelta' && !n.borrada;

/** Qué cambia en una nota al darle (o quitarle) un día. Esperar una reflexión es dejarla para retomar. */
export function cambiosVuelta(n, dia) {
  if (!dia) return { vuelve: null };
  if (esReflexion(n)) return { vuelve: dia, estado: 'retomar' };
  return n.estado === 'resuelta' ? { vuelve: dia, estado: 'abierta' } : { vuelve: dia };
}

/** Qué cambia al tocar «Listo» en lo que volvió hoy. Una simple nota no se resuelve: deja de volver. */
export const cambiosListo = (n) => (esReflexion(n) ? { estado: 'resuelta' } : { vuelve: null });

/** Cómo nombrar en una línea una nota que puede no tener texto. */
export function enBreve(n) {
  if (n.texto) return sinCasillas(n.texto);
  return n.adjuntos[0]?.tipo === 'audio' ? 'Nota de voz' : 'Foto';
}
