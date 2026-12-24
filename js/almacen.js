// Las notas en memoria, siempre iguales a las del disco. Primero se escribe en el
// disco y después se actualiza la pantalla.
import * as bd from './bd.js';
import { contar, extraer } from './etiquetas.js';

const notas = new Map();
const oyentes = new Set();
const canal = 'BroadcastChannel' in globalThis ? new BroadcastChannel('cuaderno') : null;

export async function cargar() {
  const todas = await bd.leerTodas();
  notas.clear();
  todas.forEach((n) => notas.set(n.id, n));
}

function avisar() { oyentes.forEach((f) => f()); }
export const alCambiar = (f) => oyentes.add(f);
if (canal) canal.onmessage = () => cargar().then(avisar); // cambió en otra ventana

export const obtener = (id) => notas.get(id) ?? null;
export const todas = () => [...notas.values()];
/** Notas fuera de la papelera, de la más nueva a la más vieja. */
export const vivas = () => todas().filter((n) => !n.borrada).sort((a, b) => b.creada - a.creada);
export const papelera = () => todas().filter((n) => n.borrada).sort((a, b) => b.borrada - a.borrada);

export async function guardar(lista) {
  const nuevas = [lista].flat();
  await bd.escribir(nuevas);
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

export async function eliminar(ids) {
  await bd.eliminar(ids);
  ids.forEach((id) => notas.delete(id));
  canal?.postMessage('cambio');
  avisar();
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
