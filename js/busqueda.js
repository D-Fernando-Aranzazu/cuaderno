// Búsqueda en memoria: con miles de notas responde en cada tecla.
import { clave, plano, tiene } from './etiquetas.js';
import { claveDia } from './fechas.js';

const cache = new WeakMap(); // nota -> texto sin tildes
function textoPlano(nota) {
  if (!cache.has(nota)) cache.set(nota, plano(nota.texto));
  return cache.get(nota);
}

/**
 * Todas las palabras deben aparecer. «#gy» busca por etiqueta, aunque esté a medias.
 * filtros: { consulta, estado, etiqueta, dia }
 */
export function filtrar(notas, { consulta = '', estado = '', etiqueta = '', dia = '' } = {}) {
  const partes = consulta.trim().split(/\s+/).filter(Boolean);
  const etiquetas = partes.filter((p) => p.length > 1 && p.startsWith('#')).map((p) => clave(p.slice(1)));
  const palabras = partes.filter((p) => !p.startsWith('#')).map(plano);
  return notas.filter((n) =>
    (!estado || n.estado === estado)
    && (!etiqueta || tiene(n, etiqueta))
    && (!dia || claveDia(n.creada) === dia)
    && etiquetas.every((b) => n.etiquetas.some((e) => clave(e).startsWith(b)))
    && palabras.every((p) => textoPlano(n).includes(p)));
}
