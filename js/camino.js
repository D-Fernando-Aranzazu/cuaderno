// El camino de la semana: siete días, y cada nota es una huella. Un día sin notas
// es solo sendero: aquí no hay rachas que se rompan.
import { h } from './ui.js';
import { claveDia, desdeClave, nombreDia } from './fechas.js';

const SVG = 'http://www.w3.org/2000/svg';
const LETRAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const ANCHO = 50;
const MAXIMO = 7; // huellas que caben en un día; después se juntan las que no

const alto = (x) => 27 + 11 * Math.sin(x / 38);
const giro = (x) => Math.atan((11 / 38) * Math.cos(x / 38)) * (180 / Math.PI);

function s(tipo, props) {
  const el = document.createElementNS(SVG, tipo);
  Object.entries(props).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}

/** porDia: [{ dia: '2026-12-21', total: 3 }, …]. `nueva`: anima la última huella de hoy. */
export function dibujarCamino(porDia, { nueva = false } = {}) {
  const hoy = claveDia(Date.now());
  const svg = s('svg', { viewBox: '0 0 350 54', 'aria-hidden': 'true' });
  let d = '';
  for (let x = 4; x <= 346; x += 6) d += `${d ? 'L' : 'M'}${x} ${alto(x).toFixed(1)}`;
  svg.append(s('path', { d, class: 'sendero' }));
  let paso = 0;
  porDia.forEach(({ dia, total }, i) => {
    const cuantas = Math.min(total, MAXIMO);
    for (let k = 0; k < cuantas; k++) {
      const x = i * ANCHO + (ANCHO * (k + 1)) / (cuantas + 1);
      const lado = paso++ % 2 ? 1 : -1; // pie izquierdo, pie derecho
      const g = s('g', { transform: `translate(${x.toFixed(1)} ${(alto(x) + lado * 4.5).toFixed(1)}) rotate(${giro(x).toFixed(1)})` });
      const pie = s('g', { class: `huella${nueva && dia === hoy && k === cuantas - 1 ? ' nueva' : ''}` });
      pie.append(s('ellipse', { cx: 1.8, cy: 0, rx: 3, ry: 2.1 }), s('ellipse', { cx: -3.3, cy: 0, rx: 1.6, ry: 1.5 }));
      g.append(pie);
      svg.append(g);
    }
  });
  return h('div', { class: 'camino' }, svg,
    h('div', { class: 'dias' }, porDia.map(({ dia, total }, i) =>
      h('a', {
        href: `#/notas?dia=${dia}`, class: dia === hoy ? 'hoy' : null,
        'aria-label': `${nombreDia(desdeClave(dia))}: ${total} ${total === 1 ? 'nota' : 'notas'}`,
      }, LETRAS[i]))));
}
