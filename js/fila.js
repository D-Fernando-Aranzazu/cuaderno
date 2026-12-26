// Una nota dentro de una lista. El texto la abre; en las reflexiones, el círculo abre sus
// tres estados; el farol la pasa de un grupo al otro.
import { ponerEstado, ponerGrupo } from './acciones.js';
import { verAdjuntos } from './adjuntos.js';
import { lazos } from './almacen.js';
import { claveDia, cuandoVuelve, hora, nombreDia } from './fechas.js';
import { h } from './h.js';
import { icono } from './iconos.js';
import { ESTADOS, esReflexion, porVolver } from './notas.js';
import { cuerpoNota, menu, opcionesEstado } from './ui.js';

/** Mientras el disco confirma, el botón lo muestra; así no parece que el toque se perdió. */
async function conEspera(boton, accion) {
  boton.classList.add('esperando');
  try { await accion(); } finally { boton.classList.remove('esperando'); }
}

/** Con cuántas notas va esta, por el hilo o por conexión. */
export const cuantasUnidas = (n) => lazos().juntas(n.id).size;

/** quieta: sin controles, como en la papelera. */
export function filaNota(n, { conDia = false, quieta = false } = {}) {
  const reflexion = esReflexion(n);
  const unidas = quieta ? 0 : cuantasUnidas(n);
  const destino = `#/nota/${encodeURIComponent(n.id)}`;
  const abrir = (e) => {
    if (!e.target.closest('a, button, label') && !getSelection().toString()) location.hash = destino;
  };
  const larga = !/^\s*[-*] \[[ xX]\] /m.test(n.texto) && (n.texto.length > 380 || n.texto.split('\n').length > 7);
  const nombrePaso = reflexion ? 'Pasar a Notas y datos' : 'Pasar a Reflexiones';
  return h('li', { class: `nota ${reflexion ? n.estado : 'simple'}`, 'data-id': n.id },
    h('div', { class: 'contenido' },
      n.texto && h('div', { class: `cuerpo ${larga ? 'larga' : ''}`, 'data-larga': larga, onclick: abrir }, cuerpoNota(n)),
      verAdjuntos(n.adjuntos)),
    reflexion && (quieta ? h('span', { class: 'punto' }, h('span', { class: `marca ${n.estado}` })) : h('button', {
      type: 'button', class: 'punto', title: ESTADOS[n.estado], 'aria-haspopup': 'menu', 'aria-label': `Estado: ${ESTADOS[n.estado]}. Cambiar`,
      onclick: (e) => { const b = e.currentTarget; menu(b, 'Estado', opcionesEstado(n.estado, (estado) => conEspera(b, () => ponerEstado([n.id], estado)))); },
    }, h('span', { class: `marca ${n.estado}` }))),
    h('div', { class: 'pie' },
      h('a', { href: destino },
        h('time', { datetime: claveDia(n.creada) }, conDia ? `${nombreDia(n.creada)}, ${hora(n.creada)}` : hora(n.creada))),
      n.fijada && h('span', {}, 'Fijada'),
      porVolver(n) ? h('span', { class: 'cuando' }, `Vuelve ${cuandoVuelve(n.vuelve)}`) : reflexion && n.estado !== 'abierta' && h('span', {}, ESTADOS[n.estado]),
      unidas > 0 && h('a', { class: 'lazo', href: `#/notas?con=${encodeURIComponent(n.id)}`, 'aria-label': `Unida a ${unidas} ${unidas === 1 ? 'nota' : 'notas'}. Verlas juntas` }, icono('lazo'), String(unidas)),
      !quieta && h('button', {
        type: 'button', class: `farol ${reflexion ? 'encendido' : ''}`, title: nombrePaso, 'aria-label': nombrePaso,
        onclick: (e) => conEspera(e.currentTarget, () => ponerGrupo([n.id], reflexion ? 'nota' : 'reflexion')),
      }, icono('farol'))));
}
