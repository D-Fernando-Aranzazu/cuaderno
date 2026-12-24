// Piezas de interfaz compartidas. El texto de las notas entra siempre como texto,
// nunca como HTML.
import * as almacen from './almacen.js';
import { extraer } from './etiquetas.js';
import { claveDia, cuandoVuelve, desdeClave, fechaBreve, hora, nombreDia, opcionesVuelta, sumarDias } from './fechas.js';
import { ESTADOS, ORDEN_ESTADOS, porVolver } from './notas.js';
import { alternarTarea, leerTarea } from './tareas.js';

/** h('button', { class: 'x', onclick: f }, 'Texto', otroNodo) */
export function h(tipo, props = {}, ...hijos) {
  const el = document.createElement(tipo);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

let reloj;
/** Mensaje breve, con una acción opcional: { texto, accion }. */
export function avisar(texto, boton = null, ms = 5000) {
  const caja = document.getElementById('mensaje');
  clearTimeout(reloj);
  const cerrar = () => caja.replaceChildren();
  caja.replaceChildren(h('div', {}, h('span', {}, texto), boton
    ? h('button', { type: 'button', onclick: () => { cerrar(); boton.accion(); } }, boton.texto) : h('span')));
  if (ms) reloj = setTimeout(cerrar, ms);
}

/** Muestra el error en vez de perderlo en la consola. */
export function intentar(f) {
  return async (...args) => {
    try { return await f(...args); } catch (e) {
      console.error(e);
      avisar(e?.name === 'QuotaExceededError'
        ? 'No queda espacio en el dispositivo. Libera espacio y vuelve a intentar.'
        : e?.message || 'No se pudo completar. Vuelve a intentar.', null, 9000);
      return undefined;
    }
  };
}

/** Diálogo con botones. Devuelve el valor del botón elegido, o null al cerrarlo. */
export function preguntar(titulo, parrafos, botones) {
  return new Promise((resolver) => {
    const d = h('dialog', { 'aria-label': titulo },
      h('h2', {}, titulo), [parrafos].flat().map((p) => h('p', {}, p)),
      h('div', { class: 'acciones' }, botones.map((b) =>
        h('button', { type: 'button', class: `boton ${b.clase ?? ''}`, onclick: () => d.close(b.valor) }, b.texto))));
    d.addEventListener('close', () => { d.remove(); resolver(d.returnValue || null); });
    document.body.append(d);
    d.showModal();
  });
}

/** Pregunta qué día debe volver una nota. Devuelve el día, '' para quitarlo o null si se cancela. */
export function elegirDia(actual = null) {
  return new Promise((resolver) => {
    const ahora = Date.now();
    let elegido = null;
    const elegir = (dia) => { elegido = dia; d.close(); };
    const fecha = h('input', {
      type: 'date', class: 'campo', min: claveDia(sumarDias(ahora, 1)), max: '2999-12-31',
      onchange: () => { if (fecha.value && fecha.validity.valid) elegir(fecha.value); },
    });
    const d = h('dialog', { 'aria-label': '¿Cuándo quieres que vuelva?', tabindex: '-1' },
      h('h2', {}, '¿Cuándo quieres que vuelva?'),
      h('p', { class: 'nota-suave' }, 'Ese día la verás arriba en Escribir, al abrir la app. No suena ni avisa.'),
      h('div', { class: 'dias-vuelta' }, opcionesVuelta(ahora).map(({ texto, dia }) => h('button', {
        type: 'button', 'aria-pressed': String(dia === actual), onclick: () => elegir(dia),
      }, texto, h('small', {}, fechaBreve(desdeClave(dia)))))),
      h('label', { class: 'campo-con-titulo' }, h('span', {}, 'Otro día'), fecha),
      h('div', { class: 'acciones' },
        h('button', { type: 'button', class: 'boton', onclick: () => d.close() }, 'Cancelar'),
        actual && h('button', { type: 'button', class: 'boton texto', onclick: () => elegir('') }, 'Que no vuelva')));
    d.addEventListener('close', () => { d.remove(); resolver(elegido); });
    document.body.append(d);
    d.showModal();
    d.focus(); // ningún día sale resaltado como si ya estuviera elegido
  });
}

/** Elige (o quita) el día en que una nota guardada vuelve. Esperarla es dejarla para retomar. */
export async function programar(id) {
  const { vuelve, estado } = almacen.obtener(id);
  const dia = await elegirDia(vuelve);
  if (dia === null) return;
  await almacen.cambiar(id, dia ? { vuelve: dia, estado: 'retomar' } : { vuelve: null });
  avisar(dia ? `Vuelve ${cuandoVuelve(dia)}` : 'Ya no vuelve sola', { texto: 'Deshacer', accion: intentar(() => almacen.cambiar(id, { vuelve, estado })) });
}

export function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = h('a', { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Texto de una nota con enlaces y etiquetas que se pueden tocar. */
export function textoVivo(texto) {
  const partes = [];
  let pos = 0;
  for (const m of texto.matchAll(/https?:\/\/[^\s<>]+|(?<![\p{L}\p{N}_/#&-])#[\p{L}\p{M}\p{N}_/-]+/gu)) {
    let t = m[0];
    let destino;
    if (t[0] === '#') {
      const [e] = extraer(t);
      if (!e) continue;
      destino = { class: 'en-texto', href: `#/notas?etiqueta=${encodeURIComponent(e)}` };
    } else {
      t = t.replace(/[.,;:!?)\]»"']+$/, '');
      destino = { href: t, target: '_blank', rel: 'noopener noreferrer' };
    }
    partes.push(texto.slice(pos, m.index), h('a', destino, t));
    pos = m.index + t.length;
  }
  partes.push(texto.slice(pos));
  return partes;
}

/** Contenido completo de una nota: tareas que se pueden marcar y texto con enlaces. */
export function cuerpoNota(n) {
  const partes = [];
  let suelto = [];
  const cerrar = () => { if (suelto.length) partes.push(h('div', {}, textoVivo(suelto.join('\n')))); suelto = []; };
  n.texto.split('\n').forEach((linea, i) => {
    const t = leerTarea(linea);
    if (!t) { suelto.push(linea); return; }
    cerrar();
    partes.push(h('div', { class: `tarea ${t.hecha ? 'hecha' : ''}` },
      h('label', {}, h('input', {
        type: 'checkbox', checked: t.hecha, 'aria-label': t.texto || 'Pendiente',
        onchange: intentar(() => almacen.cambiar(n.id, { texto: alternarTarea(almacen.obtener(n.id).texto, i) })),
      })), h('span', {}, textoVivo(t.texto))));
  });
  cerrar();
  return partes;
}

export async function moverAPapelera(id) {
  await almacen.cambiar(id, { borrada: Date.now() });
  avisar('En la papelera', { texto: 'Deshacer', accion: intentar(() => almacen.cambiar(id, { borrada: null })) });
}

// adjuntos.js usa este archivo; para no importarse en círculo, le entrega aquí su función.
let dibujarAdjuntos = () => null;
export const usarAdjuntos = (f) => { dibujarAdjuntos = f; };

/** Una nota en una lista. El círculo cambia el estado; el texto la abre. */
export function filaNota(n, { conDia = false } = {}) {
  const abrir = (e) => {
    if (!e.target.closest('a, button') && !getSelection().toString() && !e.target.closest('label')) location.hash = `#/nota/${encodeURIComponent(n.id)}`;
  };
  const siguiente = ORDEN_ESTADOS[(ORDEN_ESTADOS.indexOf(n.estado) + 1) % ORDEN_ESTADOS.length];
  const larga = !/^\s*[-*] \[[ xX]\] /m.test(n.texto) && (n.texto.length > 380 || n.texto.split('\n').length > 7);
  return h('li', { class: `nota ${n.estado}` },
    h('div', { class: 'contenido' },
      n.texto && h('div', { class: `cuerpo ${larga ? 'larga' : ''}`, onclick: abrir }, cuerpoNota(n)),
      dibujarAdjuntos(n.adjuntos)),
    h('button', {
      type: 'button', class: 'punto', title: ESTADOS[n.estado],
      'aria-label': `${ESTADOS[n.estado]}. Cambiar a ${ESTADOS[siguiente]}`,
      onclick: intentar(async () => {
        const antes = n.estado;
        await almacen.cambiar(n.id, { estado: siguiente });
        avisar(ESTADOS[siguiente], { texto: 'Deshacer', accion: intentar(() => almacen.cambiar(n.id, { estado: antes })) });
      }),
    }, h('span', { class: `marca ${n.estado}` })),
    h('div', { class: 'pie' },
      h('a', { href: `#/nota/${encodeURIComponent(n.id)}` },
        h('time', { datetime: claveDia(n.creada) }, conDia ? `${nombreDia(n.creada)}, ${hora(n.creada)}` : hora(n.creada))),
      n.fijada && h('span', {}, 'Fijada'),
      porVolver(n) ? h('span', { class: 'cuando' }, `Vuelve ${cuandoVuelve(n.vuelve)}`) : n.estado !== 'abierta' && h('span', {}, ESTADOS[n.estado]),
      n.continua && h('span', {}, 'Continúa otra idea')));
}

/** Selector de los tres estados. */
export function selectorEstado(actual, alElegir) {
  const grupo = h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Estado' });
  const pintar = (elegido) => grupo.replaceChildren(...ORDEN_ESTADOS.map((e) =>
    h('button', {
      type: 'button', 'aria-pressed': String(e === elegido),
      onclick: () => { pintar(e); alElegir(e); },
    }, h('span', { class: `marca ${e}` }), ESTADOS[e])));
  pintar(actual);
  return grupo;
}
