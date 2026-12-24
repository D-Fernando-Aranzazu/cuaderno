// Forma de una nota y sus estados. Es el único sitio donde se crea una.
import { extraer } from './etiquetas.js';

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
    continua: null, // id de la nota de la que nace esta
    borrada: null, // fecha en que fue a la papelera
    ...extra,
  };
}

/** Añade etiquetas al final del texto, sin repetir las que ya están. */
export function conEtiquetas(texto, nuevas) {
  const faltan = extraer(nuevas.map((n) => `#${n.replace(/^#/, '')}`).join(' '))
    .filter((e) => !extraer(texto).includes(e));
  return faltan.length ? `${texto.trimEnd()} ${faltan.map((e) => `#${e}`).join(' ')}` : texto;
}
