// Mensajes breves al pie de la pantalla, y la regla de oro de esta app: «guardado» se
// dice cuando el disco lo confirmó; mientras tanto se dice que se está guardando, y si
// falla se dice que falló y cómo seguir.
import { h } from './h.js';
import { icono } from './iconos.js';

const caja = document.getElementById('mensaje');
let actual = null;

/**
 * Muestra un mensaje. boton: { texto, accion }. ms = 0 lo deja hasta que algo lo reemplace.
 * tipo: «listo» (con visto), «espera» o «error». viaja: sobrevive a un cambio de pantalla.
 */
export function avisar(texto, boton = null, ms = 5000, { tipo = '', viaja = false } = {}) {
  clearTimeout(actual?.reloj);
  const este = { tipo, viaja };
  actual = este;
  caja.replaceChildren(h('div', { class: tipo, role: tipo === 'error' ? 'alert' : null },
    tipo === 'listo' && icono('listo'), tipo === 'espera' && h('span', { class: 'girando' }),
    h('span', {}, texto),
    boton && h('button', { type: 'button', onclick: () => { cerrarAviso(); boton.accion(); } }, boton.texto)));
  hacerSitio();
  if (ms) este.reloj = setTimeout(() => { if (actual === este) cerrarAviso(); }, ms);
}

export function cerrarAviso() {
  clearTimeout(actual?.reloj);
  actual = null;
  caja.replaceChildren();
  hacerSitio();
}

/** En Escribir el aviso sale arriba. Si es de los que se quedan, el texto baja para no quedar tapado. */
function hacerSitio() {
  const seQueda = document.body.dataset.ruta === 'escribir' && (actual?.tipo === 'error' || actual?.tipo === 'espera');
  if (seQueda) document.body.style.setProperty('--aviso', `${caja.offsetHeight + 8}px`);
  else document.body.style.removeProperty('--aviso');
}

/** Al empezar otra cosa (buscar, cambiar de pantalla) sobra el aviso de la anterior. */
export function soltarAviso() {
  if (!actual || actual.tipo === 'espera' || actual.tipo === 'error') return;
  if (actual.viaja) actual.viaja = false; else cerrarAviso();
}

/** Confirmación de algo que ya está en el disco, con Deshacer si se puede. */
export const confirmar = (texto, deshacer = null, { ms = 5000, viaja = false } = {}) =>
  avisar(texto, deshacer && {
    texto: 'Deshacer', accion: guardando(async () => { await deshacer(); avisar('Deshecho', null, 2500, { tipo: 'listo' }); }),
  }, ms, { tipo: 'listo', viaja });

/** Espera una operación del disco. Si tarda, lo dice; al terminar retira ese mensaje. */
export async function esperando(operacion) {
  const espera = (texto) => avisar(texto, null, 0, { tipo: 'espera' });
  const relojes = [
    setTimeout(() => espera('Guardando'), 500),
    setTimeout(() => espera('El celular está tardando en guardar. No cierres la app: lo que escribiste sigue aquí.'), 3500),
  ];
  try { return await operacion(); } finally {
    relojes.forEach(clearTimeout);
    if (actual?.tipo === 'espera') cerrarAviso();
  }
}

/** Qué decir cuando algo falla. */
export function motivo(e) {
  if (e?.name === 'QuotaExceededError') return 'No queda espacio en el dispositivo. Libera espacio y vuelve a intentar.';
  return e?.message || 'No se pudo completar. Vuelve a intentar.';
}

/** Muestra el error en vez de perderlo en la consola. */
export function intentar(f) {
  return async (...args) => {
    try { return await f(...args); } catch (e) {
      console.error(e);
      avisar(motivo(e), null, 9000, { tipo: 'error' });
      return undefined;
    }
  };
}

/**
 * Como `intentar`, para lo que se guarda: espera al disco, y si falla dice que no se guardó
 * y ofrece repetirlo. `alFallar` devuelve la pantalla a lo que de verdad está guardado.
 */
export function guardando(f, { alFallar = null, detalle = '' } = {}) {
  const correr = async (...args) => {
    try { return await esperando(() => f(...args)); } catch (e) {
      console.error(e);
      alFallar?.();
      avisar(`No se guardó. ${motivo(e)}${detalle && ` ${detalle}`}`, { texto: 'Reintentar', accion: () => correr(...args) }, 0, { tipo: 'error' });
      return undefined;
    }
  };
  return correr;
}
