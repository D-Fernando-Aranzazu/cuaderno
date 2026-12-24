// Las notas en memoria, siempre iguales a las del disco. Primero se escribe en el
// disco y después se actualiza la pantalla.
import * as bd from './bd.js';
import { contar, extraer } from './etiquetas.js';
import { alDia } from './notas.js';

const notas = new Map();
const oyentes = new Set();
const canal = 'BroadcastChannel' in globalThis ? new BroadcastChannel('cuaderno') : null;

export async function cargar() {
  const todas = await bd.leerTodas();
  notas.clear();
  todas.forEach((n) => notas.set(n.id, alDia(n)));
}

function avisar() { oyentes.forEach((f) => f()); }
export const alCambiar = (f) => oyentes.add(f);
if (canal) canal.onmessage = () => cargar().then(avisar); // cambió en otra ventana

export const obtener = (id) => notas.get(id) ?? null;
export const todas = () => [...notas.values()];
/** Notas fuera de la papelera, de la más nueva a la más vieja. */
export const vivas = () => todas().filter((n) => !n.borrada).sort((a, b) => b.creada - a.creada);
export const papelera = () => todas().filter((n) => n.borrada).sort((a, b) => b.borrada - a.borrada);

/** Guarda notas y, en la misma operación, los archivos nuevos que usen. */
export async function guardar(lista, archivos = []) {
  const nuevas = [lista].flat();
  await bd.escribir(nuevas, archivos);
  nuevas.forEach((n) => notas.set(n.id, n));
  canal?.postMessage('cambio');
  avisar();
}

/** Cambia campos de una nota y recalcula sus etiquetas si cambió el texto. */
export async function cambiar(id, cambios) {
  if (!notas.has(id)) throw new Error('Esa nota ya no existe.');
  const nota = { ...notas.get(id), ...cambios, modificada: Date.now() };
  if ('texto' in cambios) nota.etiquetas = extraer(nota.texto);
  await guardar(nota);
  return nota;
}

const usados = (lista) => new Set(lista.flatMap((n) => n.adjuntos.map((a) => a.id)));

/** Elimina para siempre, junto con los archivos que ninguna otra nota use. */
export async function eliminar(ids, { conservarArchivos = false } = {}) {
  const fuera = new Set(ids);
  const quedan = usados(todas().filter((n) => !fuera.has(n.id)));
  const archivos = [...usados(todas().filter((n) => fuera.has(n.id)))].filter((a) => !quedan.has(a));
  await bd.eliminar(ids, conservarArchivos ? [] : archivos);
  ids.forEach((id) => notas.delete(id));
  canal?.postMessage('cambio');
  avisar();
}

export const { leerArchivo, idsArchivos } = bd;
export const guardarArchivos = (archivos) => bd.escribir([], archivos);

/** Adjuntos que esperan en el borrador, todavía sin nota. */
export function adjuntosBorrador() {
  try { return JSON.parse(ajustes.leer('borrador-adjuntos', '[]')); } catch { return []; }
}

/**
 * Borra archivos que ya no usa nadie (fotos quitadas de una nota). Espera un día,
 * para no tocar nada que se pueda deshacer. La fecha está al comienzo de cada id.
 */
export async function limpiarSueltos() {
  const enUso = usados(todas());
  adjuntosBorrador().forEach((a) => enUso.add(a.id));
  const limite = Date.now() - 86400000;
  const sueltos = (await bd.idsArchivos()).filter((id) => !enUso.has(id) && parseInt(id.split('-')[0], 36) < limite);
  if (sueltos.length) await bd.eliminar([], sueltos);
}

// Etiquetas de arranque, para que desde el primer día haya qué tocar.
const SEMILLA = ['reflexion', 'gym', 'lectura', 'estudio', 'trabajo', 'plata', 'compras',
  'enlace', 'borrador', 'dato', 'ia', 'spinoza', 'mesa'];

/** Etiquetas usadas (las más frecuentes primero) y, al final, las de arranque. */
export function etiquetasConocidas() {
  const usadas = contar(vivas());
  const claves = new Set(usadas.map((e) => e.clave));
  return [...usadas, ...SEMILLA.filter((e) => !claves.has(e)).map((e) => ({ clave: e, etiqueta: e, total: 0 }))];
}

// Preferencias pequeñas. Llevan prefijo porque en GitHub Pages todos los proyectos
// de una misma cuenta comparten este espacio.
export const ajustes = {
  leer(nombre, defecto = null) {
    try { return localStorage.getItem(`cuaderno:${nombre}`) ?? defecto; } catch { return defecto; }
  },
  poner(nombre, valor) {
    try {
      if (valor === null) localStorage.removeItem(`cuaderno:${nombre}`);
      else localStorage.setItem(`cuaderno:${nombre}`, valor);
    } catch { /* almacenamiento lleno o bloqueado: la app sigue funcionando */ }
  },
};
