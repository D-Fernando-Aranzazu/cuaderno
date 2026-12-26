// Búsqueda en memoria: con miles de notas responde en cada tecla.
import { clave, plano, tiene } from './etiquetas.js';
import { claveDia } from './fechas.js';
import { esReflexion, grupoDe, porVolver } from './notas.js';
import { tienePendientes } from './tareas.js';
import { hablaDe } from './temas.js';

/** Un dato que se calcula una vez por nota. Al editarla cambia el objeto, y con él el dato. */
function recordar(f) {
  const cache = new WeakMap();
  return (n) => { if (!cache.has(n)) cache.set(n, f(n)); return cache.get(n); };
}
const textoPlano = recordar((n) => plano(n.texto));
const pendiente = recordar((n) => tienePendientes(n.texto));
const enlace = recordar((n) => /https?:\/\/\S/i.test(n.texto));
const dia = recordar((n) => claveDia(n.creada));

/** Qué contiene una nota, además de texto. */
export const TIPOS = {
  vuelve: { nombre: 'Vuelven', prueba: porVolver },
  foto: { nombre: 'Fotos', prueba: (n) => n.adjuntos.some((a) => a.tipo === 'imagen') },
  pendiente: { nombre: 'Pendientes', prueba: pendiente },
  audio: { nombre: 'Voz', prueba: (n) => n.adjuntos.some((a) => a.tipo === 'audio') },
  enlace: { nombre: 'Enlaces', prueba: enlace },
};

/**
 * Todas las palabras deben aparecer. «#gy» busca por etiqueta, aunque esté a medias.
 * filtros: { consulta, grupo, estado, etiqueta, dia, tipo, tema }. El estado es solo de las reflexiones.
 */
export function filtrar(notas, { consulta = '', grupo = '', estado = '', etiqueta = '', dia: cual = '', tipo = '', tema = '' } = {}) {
  const partes = consulta.trim().split(/\s+/).filter(Boolean);
  const etiquetas = partes.filter((p) => p.length > 1 && p.startsWith('#')).map((p) => clave(p.slice(1)));
  const palabras = partes.filter((p) => !p.startsWith('#')).map(plano);
  return notas.filter((n) =>
    (!grupo || grupoDe(n) === grupo)
    && (!estado || (n.estado === estado && esReflexion(n)))
    && (!etiqueta || tiene(n, etiqueta))
    && (!tipo || TIPOS[tipo].prueba(n))
    && (!cual || dia(n) === cual)
    && (!tema || hablaDe(n, tema))
    && etiquetas.every((b) => n.etiquetas.some((e) => clave(e).startsWith(b)))
    && palabras.every((p) => textoPlano(n).includes(p)));
}
