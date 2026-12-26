// Temas: las palabras que vuelven en tus reflexiones. Cada una abre juntas las notas que
// hablan de eso, y con un toque quedan todas con su etiqueta.
import * as almacen from '../almacen.js';
import { ajustes } from '../almacen.js';
import { confirmar } from '../avisos.js';
import { haceCuanto } from '../fechas.js';
import { h } from '../h.js';
import { icono } from '../iconos.js';
import { ESTADOS, ORDEN_ESTADOS, enBreve, esReflexion } from '../notas.js';
import { temas } from '../temas.js';

const leerDescartados = () => { try { return new Set(JSON.parse(ajustes.leer('temas-descartados', '[]'))); } catch { return new Set(); } };
const guardarDescartados = (s) => ajustes.poner('temas-descartados', s.size ? JSON.stringify([...s]) : null);

export function vistaTemas(raiz) {
  let verHechos = false;

  function tarjeta(t) {
    const total = t.notas.length;
    const muestra = [...t.notas].sort((a, b) => b.creada - a.creada)[0];
    const porEstado = ORDEN_ESTADOS.map((e) => [e, t.notas.filter((n) => n.estado === e).length]).filter(([, n]) => n);
    return h('li', { class: 'tema' },
      h('a', { href: `#/notas?tema=${encodeURIComponent(t.clave)}` },
        h('strong', {}, t.nombre), h('span', { class: 'cuantas' }, `${total} reflexiones`),
        h('span', { class: 'proporcion', role: 'img', 'aria-label': porEstado.map(([e, n]) => `${n} ${ESTADOS[e].toLowerCase()}`).join(', ') },
          porEstado.map(([e, n]) => { const tramo = h('i', { class: e }); tramo.style.flexGrow = n; return tramo; })),
        h('span', { class: 'detalle' }, [t.junto.length && `Casi siempre junto a ${t.junto.join(', ').replace(/, ([^,]*)$/, ' y $1')}`, `Desde ${haceCuanto(t.desde)}`,
          t.sinEtiqueta && t.sinEtiqueta < total && `${total - t.sinEtiqueta} ya con etiqueta`].filter(Boolean).join('. ')),
        h('span', { class: 'muestra-tema' }, enBreve(muestra))),
      t.sinEtiqueta > 0 && h('button', {
        type: 'button', class: 'boton-icono', 'aria-label': `No mostrar el tema ${t.nombre}`, title: 'No mostrar este tema',
        onclick: () => {
          const d = leerDescartados().add(t.clave);
          guardarDescartados(d);
          pintar();
          confirmar(`«${t.nombre}» ya no sale en Temas`, () => { const x = leerDescartados(); x.delete(t.clave); guardarDescartados(x); pintar(); });
        },
      }, icono('cerrar')));
  }

  function pintar() {
    const todos = temas(almacen.vivas(), { descartados: leerDescartados() });
    const porOrdenar = todos.filter((t) => t.sinEtiqueta);
    const hechos = todos.filter((t) => !t.sinEtiqueta);
    const reflexiones = almacen.vivas().filter(esReflexion).length;
    const descartados = leerDescartados().size;
    raiz.replaceChildren(
      h('div', { class: 'cabecera' },
        h('a', { class: 'boton-icono al-borde', href: '#/notas?grupo=reflexion', 'aria-label': 'Volver a Reflexiones' }, icono('atras')),
        h('h1', {}, 'Temas')),
      h('p', { class: 'nota-suave' }, 'Palabras que vuelven en tus reflexiones y todavía no son etiqueta. Toca una para leer juntas las que hablan de eso y ordenarlas de una vez.'),
      porOrdenar.length ? h('ul', { class: 'temas' }, porOrdenar.map(tarjeta))
        : h('p', {}, reflexiones < 6 ? 'Cuando tengas más reflexiones, aquí verás de qué hablan.'
          : 'No queda ningún tema por ordenar: lo que se repite ya tiene etiqueta.'),
      hechos.length ? h('details', { open: verHechos, ontoggle: (e) => { verHechos = e.currentTarget.open; } },
        h('summary', {}, `Ya con etiqueta (${hechos.length})`), h('ul', { class: 'temas' }, hechos.map(tarjeta))) : '',
      descartados ? h('p', {}, h('button', { type: 'button', class: 'boton texto', onclick: () => { guardarDescartados(new Set()); pintar(); } },
        `Volver a mostrar ${descartados === 1 ? 'el tema oculto' : `los ${descartados} temas ocultos`}`)) : '');
  }
  pintar();
  return { pintar };
}
