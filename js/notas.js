// Forma de una nota y sus estados. Es el único sitio donde se crea una.
import { extraer } from './etiquetas.js';
import { sinCasillas } from './tareas.js';

export const ESTADOS = {
  abierta: 'Abierta',
  retomar: 'Para retomar',
  resuelta: 'Resuelta',
};
export const ORDEN_ESTADOS = Object.keys(ESTADOS);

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

/** Completa las notas guardadas por versiones anteriores, que no tenían estos campos. */
export const alDia = (n) => ({ ...n, adjuntos: n.adjuntos ?? [], fijada: n.fijada ?? false, vuelve: n.vuelve ?? null });

/** ¿Tiene un día pendiente para volver? Resolverla o tirarla lo cancela. */
export const porVolver = (n) => Boolean(n.vuelve) && n.estado !== 'resuelta' && !n.borrada;

/** Cómo nombrar en una línea una nota que puede no tener texto. */
export function enBreve(n) {
  if (n.texto) return sinCasillas(n.texto);
  return n.adjuntos[0]?.tipo === 'audio' ? 'Nota de voz' : 'Foto';
}
