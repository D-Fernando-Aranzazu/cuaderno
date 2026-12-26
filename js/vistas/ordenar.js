// Ordenar: las notas sin etiqueta, una por una. Pensado para ratos muertos
// (entre series, en el bus) y para poner al día lo que llegó de WhatsApp.
import { verAdjuntos } from '../adjuntos.js';
import * as almacen from '../almacen.js';
import { clave } from '../etiquetas.js';
import { hora, nombreDia } from '../fechas.js';
import { REFLEXION, conEtiquetas } from '../notas.js';
import { tirar } from '../acciones.js';
import { avisar, confirmar, guardando } from '../avisos.js';
import { h } from '../h.js';
import { selectorEstado, selectorGrupo, textoVivo } from '../ui.js';

const saltadas = new Set(); // solo dura mientras la app está abierta

export function vistaOrdenar(raiz) {
  let actual = null;
  let ocupado = false; // para que el aviso de cambio no redibuje a mitad de un paso
  function pintar() {
    if (ocupado) return;
    const pendientes = almacen.vivas().filter((n) => !n.etiquetas.length);
    const n = pendientes.find((x) => !saltadas.has(x.id));
    if (n && n === actual) return;
    actual = n;
    if (!n) {
      raiz.replaceChildren(h('h1', {}, pendientes.length ? 'Llegaste al final' : 'Todo tiene etiqueta'),
        h('p', {}, pendientes.length ? `Quedan ${pendientes.length} que saltaste.` : 'Cuando guardes notas sin etiqueta, podrás ordenarlas aquí.'),
        h('div', { class: 'acciones' },
          pendientes.length ? h('button', { type: 'button', class: 'boton principal', onclick: () => { saltadas.clear(); pintar(); } }, 'Volver a verlas') : '',
          h('a', { class: 'boton', href: '#/' }, 'Escribir')));
      return;
    }
    const elegidas = new Set();
    let { estado } = n;
    let grupo = 'nota';
    const estados = selectorEstado(estado, (e) => { estado = e; });
    estados.hidden = true;
    const siguiente = h('button', { type: 'button', class: 'boton principal', onclick: guardando(async () => {
      const nuevas = [...(grupo === 'reflexion' ? [REFLEXION] : []), ...elegidas, ...nueva.value.trim().split(/[\s,]+/).filter(Boolean)];
      if (conEtiquetas(n.texto, nuevas) === n.texto) { avisar('Elige una etiqueta, márcala como reflexión o sáltala'); return; }
      ocupado = true;
      let hechos;
      try {
        hechos = await almacen.cambiarVarias([n.id], (x) => ({ texto: conEtiquetas(x.texto, nuevas), ...(grupo === 'reflexion' ? { estado } : {}) }));
      } finally { ocupado = false; }
      confirmar('Guardada y ordenada', () => almacen.deshacer(hechos));
      pintar();
      scrollTo(0, 0);
    }) }, 'Guardar y seguir');
    const nueva = h('input', {
      class: 'campo', placeholder: 'Otra etiqueta', 'aria-label': 'Otra etiqueta', autocapitalize: 'none', autocomplete: 'off',
      onkeydown: (e) => { if (e.key === 'Enter') siguiente.click(); },
    });
    raiz.replaceChildren(
      h('div', { class: 'cabecera' }, h('h1', {}, 'Ordenar'), h('span', { class: 'nota-suave' }, `Quedan ${pendientes.length}`)),
      h('article', { class: 'reencuentro' }, h('p', { class: 'nota-suave' }, `${nombreDia(n.creada)}, ${hora(n.creada)}`),
        n.texto && h('div', { class: 'cuerpo' }, textoVivo(n.texto)), verAdjuntos(n.adjuntos)),
      h('div', { class: 'fila-etiquetas envuelta', role: 'group', 'aria-label': 'Etiquetas' },
        almacen.etiquetasConocidas().filter((e) => e.clave !== REFLEXION).slice(0, 16).map((e) => h('button', {
          type: 'button', class: 'etiqueta', 'aria-pressed': 'false',
          onclick: (ev) => {
            const puesta = [...elegidas].some((x) => clave(x) === e.clave);
            if (puesta) elegidas.delete(e.etiqueta); else elegidas.add(e.etiqueta);
            ev.currentTarget.setAttribute('aria-pressed', String(!puesta));
          },
        }, `#${e.etiqueta}`))),
      nueva, selectorGrupo(grupo, (g) => { grupo = g; estados.hidden = g !== 'reflexion'; }), estados,
      h('div', { class: 'acciones' }, siguiente,
        h('button', { type: 'button', class: 'boton', onclick: () => { saltadas.add(n.id); pintar(); } }, 'Saltar'),
        h('button', { type: 'button', class: 'boton texto peligro', onclick: () => tirar([n.id]) }, 'Papelera')));
  }
  pintar();
  return { pintar };
}
