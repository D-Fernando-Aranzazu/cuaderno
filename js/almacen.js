// Las notas en memoria, siempre iguales a las del disco. Primero se escribe en el
// disco y, solo cuando este confirma, se actualiza la memoria y la pantalla.
import * as bd from './bd.js';
import { contar, extraer } from './etiquetas.js';
import { tejer } from './lazos.js';
import { alDia } from './notas.js';

const notas = new Map();
const oyentes = new Set();
const canal = 'BroadcastChannel' in globalThis ? new BroadcastChannel('cuaderno') : null;
let edicion = 0; // sube con cada cambio
let cargadas = false;

/** Un cálculo sobre todas las notas que solo se repite si algo cambió. No modificar lo que entrega. */
export function derivado(f) {
  let hecho = -1;
  let valor;
  return () => { if (hecho !== edicion) { valor = f(); hecho = edicion; } return valor; };
}

/** `cambio.ids`: qué notas cambiaron, o null si pudo ser cualquiera. */
function avisar(cambio) {
  edicion += 1;
  // Una pantalla que falla al pintarse no convierte en error algo que sí se guardó.
  oyentes.forEach((f) => { try { f(cambio); } catch (e) { console.error(e); } });
}
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

const iguales = (a, b) => a.modificada === b.modificada && JSON.stringify(a) === JSON.stringify(b);

/** Trae del disco. La nota que no cambió conserva su objeto, para no redibujarla. */
export async function cargar() {
  const leidas = (await bd.leerTodas()).map(alDia);
  const vigentes = new Set(leidas.map((n) => n.id));
  const cambiaron = new Set([...notas.keys()].filter((id) => !vigentes.has(id)));
  cambiaron.forEach((id) => notas.delete(id));
  leidas.forEach((n) => {
    const previa = notas.get(n.id);
    if (previa && iguales(previa, n)) return;
    notas.set(n.id, n);
    cambiaron.add(n.id);
  });
  const primera = !cargadas;
  cargadas = true;
  if (cambiaron.size || primera) avisar({ ids: primera ? null : cambiaron });
}
export const listo = () => cargadas;

/** Cambió en otra ventana: se releen solo esas notas. La 2.3 no decía cuáles. */
async function traer(ids) {
  if (!ids || ids.length > 300) { await cargar(); return; }
  (await bd.leerVarias(ids)).forEach((n, i) => { if (n) notas.set(n.id, alDia(n)); else notas.delete(ids[i]); });
  avisar({ ids: new Set(ids) });
}
if (canal) canal.onmessage = ({ data }) => { if (cargadas) traer(data?.ids).catch(console.error); };

function publicar(ids) {
  canal?.postMessage({ ids });
  avisar({ ids: new Set(ids) });
}

export const obtener = (id) => notas.get(id) ?? null;
export const todas = () => [...notas.values()];
/** Notas fuera de la papelera, de la más nueva a la más vieja. */
export const vivas = derivado(() => todas().filter((n) => !n.borrada).sort((a, b) => b.creada - a.creada));
export const papelera = derivado(() => todas().filter((n) => n.borrada).sort((a, b) => b.borrada - a.borrada));

/** Los hilos y las conexiones entre las notas. */
export const lazos = derivado(() => tejer(todas()));

/** Cuándo se confirmó el último guardado y cuánto tardó: se muestra en Más. */
let ultimoGuardado = null;
export const saludGuardado = async () => ({ ...ultimoGuardado, enDisco: await bd.contarNotas(), enPantalla: notas.size });
async function medir(operacion) {
  const inicio = performance.now();
  const r = await operacion();
  ultimoGuardado = { cuando: Date.now(), ms: Math.round(performance.now() - inicio) };
  return r;
}

/** Guarda notas y, en la misma operación, los archivos nuevos que usen. */
export async function guardar(lista, archivos = []) {
  const nuevas = [lista].flat();
  if (!nuevas.length && !archivos.length) return;
  await medir(() => bd.escribir(nuevas, archivos));
  nuevas.forEach((n) => notas.set(n.id, n));
  publicar(nuevas.map((n) => n.id));
}

/** La nota con los cambios puestos, o null si no cambia nada (y entonces no cuenta como editada). */
function editar(cruda, cambios, ahora) {
  const nota = alDia(cruda);
  const c = typeof cambios === 'function' ? cambios(nota) : cambios;
  const igual = (a, b) => a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b));
  if (!c || Object.keys(c).every((k) => igual(c[k], nota[k]))) return null;
  // Siempre posterior a la edición anterior, aunque el reloj del celular se haya atrasado.
  const nueva = { ...nota, ...c, modificada: Math.max(ahora, nota.modificada + 1) };
  if ('texto' in c) nueva.etiquetas = extraer(nueva.texto);
  return nueva;
}

async function escribirCambios(ids, f) {
  const hechos = await medir(() => bd.cambiar(ids, f));
  if (hechos.length) {
    hechos.forEach(({ despues }) => notas.set(despues.id, alDia(despues)));
    publicar(hechos.map(({ despues }) => despues.id));
  }
  return hechos;
}

/**
 * Cambia varias notas de una vez: entran todas o ninguna. `cambios` son los campos, o una
 * función que los calcula para cada nota. Entrega [{ antes, despues }] para poder deshacer.
 */
export function cambiarVarias(ids, cambios) {
  const ahora = Date.now();
  return escribirCambios(ids, (cruda) => cruda && editar(cruda, cambios, ahora));
}

/** Cambia campos de una nota y recalcula sus etiquetas si cambió el texto. */
export async function cambiar(id, cambios) {
  const ahora = Date.now();
  await escribirCambios([id], (cruda) => {
    if (!cruda) throw new Error('Esa nota ya no existe.');
    return editar(cruda, cambios, ahora);
  });
  return notas.get(id);
}

/**
 * Deshace lo que hizo `cambiarVarias`. La nota vuelve a ser exactamente la de antes, con su
 * fecha de edición: si no, un toque equivocado le ganaría luego a una copia más nueva.
 * Si entretanto se editó algo más, solo se devuelve lo que aquel cambio había tocado.
 */
export function deshacer(hechos) {
  const ahora = Date.now();
  const por = new Map(hechos.map((h) => [h.despues.id, h]));
  return escribirCambios([...por.keys()], (cruda, id) => {
    if (!cruda) return null;
    const { antes, despues } = por.get(id);
    if (cruda.modificada === despues.modificada) return antes;
    const previa = alDia(antes);
    const tocados = Object.keys(despues).filter((k) => k !== 'modificada' && k !== 'etiquetas'
      && JSON.stringify(previa[k]) !== JSON.stringify(despues[k]) && JSON.stringify(cruda[k]) === JSON.stringify(despues[k]));
    return editar(cruda, Object.fromEntries(tocados.map((k) => [k, previa[k]])), ahora);
  });
}

const usados = (lista) => new Set(lista.flatMap((n) => n.adjuntos.map((a) => a.id)));

/** Elimina para siempre, junto con los archivos que ninguna otra nota use. */
export async function eliminar(ids, { conservarArchivos = false } = {}) {
  const fuera = new Set(ids);
  const quedan = usados(todas().filter((n) => !fuera.has(n.id)));
  const archivos = [...usados(todas().filter((n) => fuera.has(n.id)))].filter((a) => !quedan.has(a));
  await bd.eliminar(ids, conservarArchivos ? [] : archivos);
  ids.forEach((id) => notas.delete(id));
  publicar(ids);
}

export const { leerArchivo, idsArchivos, guardarArchivos } = bd;

/** Adjuntos que esperan en el borrador, todavía sin nota. */
export function adjuntosBorrador() {
  try { return JSON.parse(ajustes.leer('borrador-adjuntos', '[]')); } catch { return []; }
}

/**
 * Borra archivos que ya no usa nadie (fotos quitadas de una nota). Espera un día,
 * para no tocar nada que se pueda deshacer. La fecha está al comienzo de cada id.
 */
export async function limpiarSueltos() {
  if (!cargadas) return;
  const enUso = usados(todas());
  adjuntosBorrador().forEach((a) => enUso.add(a.id));
  const limite = Date.now() - 86400000;
  const sueltos = (await bd.idsArchivos()).filter((id) => !enUso.has(id) && parseInt(id.split('-')[0], 36) < limite);
  if (sueltos.length) await bd.eliminarArchivos(sueltos);
}

// Etiquetas de arranque, para que desde el primer día haya qué tocar.
const SEMILLA = ['reflexion', 'gym', 'lectura', 'estudio', 'trabajo', 'plata', 'compras',
  'enlace', 'borrador', 'dato', 'ia', 'spinoza', 'mesa'];

/** Etiquetas usadas (las más frecuentes primero) y, al final, las de arranque. */
export const etiquetasConocidas = derivado(() => {
  const usadas = contar(vivas());
  const claves = new Set(usadas.map((e) => e.clave));
  return [...usadas, ...SEMILLA.filter((e) => !claves.has(e)).map((e) => ({ clave: e, etiqueta: e, total: 0 }))];
});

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

// Lo que se está editando en una nota se anota aquí en cada tecla y se borra cuando el disco
// confirma. Si Android cierra la app a mitad de camino, al volver se guarda.
export const ediciones = {
  leer() { try { return JSON.parse(ajustes.leer('ediciones', '{}')) ?? {}; } catch { return {}; } },
  poner(id, edicionPendiente) {
    const todasEllas = this.leer();
    if (edicionPendiente) todasEllas[id] = edicionPendiente; else if (!(id in todasEllas)) return; else delete todasEllas[id];
    ajustes.poner('ediciones', Object.keys(todasEllas).length ? JSON.stringify(todasEllas) : null);
  },
};
