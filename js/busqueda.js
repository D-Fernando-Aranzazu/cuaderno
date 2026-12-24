// Búsqueda en memoria: con miles de notas responde en cada tecla.
import { clave, plano, tiene } from './etiquetas.js';
import { claveDia } from './fechas.js';
import { porVolver } from './notas.js';
import { tienePendientes } from './tareas.js';

const cache = new WeakMap(); // nota -> texto sin tildes
function textoPlano(nota) {
  if (!cache.has(nota)) cache.set(nota, plano(nota.texto));
  return cache.get(nota);
}

/** Qué contiene una nota, además de texto. */
export const TIPOS = {
  vuelve: { nombre: 'Vuelven', prueba: porVolver },
  foto: { nombre: 'Fotos', prueba: (n) => n.adjuntos.some((a) => a.tipo === 'imagen') },
  pendiente: { nombre: 'Pendientes', prueba: (n) => tienePendientes(n.texto) },
  audio: { nombre: 'Voz', prueba: (n) => n.adjuntos.some((a) => a.tipo === 'audio') },
  enlace: { nombre: 'Enlaces', prueba: (n) => /https?:\/\/\S/i.test(n.texto) },
};

/**
 * Todas las palabras deben aparecer. «#gy» busca por etiqueta, aunque esté a medias.
 * filtros: { consulta, estado, etiqueta, dia, tipo }
 */
export function filtrar(notas, { consulta = '', estado = '', etiqueta = '', dia = '', tipo = '' } = {}) {
  const partes = consulta.trim().split(/\s+/).filter(Boolean);
  const etiquetas = partes.filter((p) => p.length > 1 && p.startsWith('#')).map((p) => clave(p.slice(1)));
  const palabras = partes.filter((p) => !p.startsWith('#')).map(plano);
  return notas.filter((n) =>
    (!estado || n.estado === estado)
    && (!etiqueta || tiene(n, etiqueta))
    && (!tipo || TIPOS[tipo].prueba(n))
    && (!dia || claveDia(n.creada) === dia)
    && etiquetas.every((b) => n.etiquetas.some((e) => clave(e).startsWith(b)))
    && palabras.every((p) => textoPlano(n).includes(p)));
}
