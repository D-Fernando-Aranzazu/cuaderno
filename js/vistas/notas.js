// Lista con búsqueda instantánea. El campo de búsqueda no se vuelve a crear al
// filtrar, para que el cursor no salte.
import * as almacen from '../almacen.js';
import { miniatura } from '../adjuntos.js';
import { TIPOS, filtrar } from '../busqueda.js';
import { contar, clave } from '../etiquetas.js';
import { claveDia, desdeClave, inicioDia, nombreDia } from '../fechas.js';
import { ESTADOS, ORDEN_ESTADOS } from '../notas.js';
import { quitarResaltado, resaltar } from '../resaltar.js';
import { filaNota, h } from '../ui.js';

const PAGINA = 60;

export function vistaNotas(raiz, parametros) {
  const filtro = {
    consulta: parametros.get('q') ?? '',
    estado: parametros.get('estado') ?? '',
    etiqueta: parametros.get('etiqueta') ?? '',
    tipo: Object.hasOwn(TIPOS, parametros.get('tipo')) ? parametros.get('tipo') : '',
    dia: desdeClave(parametros.get('dia')) ? parametros.get('dia') : '',
  };
  let visibles = PAGINA;

  const buscar = h('input', {
    class: 'campo', type: 'search', value: filtro.consulta, id: 'buscar', enterkeyhint: 'search',
    placeholder: 'Buscar palabras o #etiqueta', 'aria-label': 'Buscar en tus notas', autocomplete: 'off',
    oninput: () => cambiar({ consulta: buscar.value }),
  });
  const estados = h('div', { class: 'fila-etiquetas', role: 'group', 'aria-label': 'Filtrar por estado' });
  const etiquetas = h('div', { class: 'fila-etiquetas', role: 'group', 'aria-label': 'Filtrar por etiqueta' });
  const cuenta = h('p', { class: 'nota-suave', role: 'status' });
  const lista = h('div', { class: 'lista' });
  const final = h('div');

  function cambiar(cambios) {
    Object.assign(filtro, cambios);
    visibles = PAGINA;
    const p = new URLSearchParams();
    if (filtro.consulta) p.set('q', filtro.consulta);
    ['estado', 'tipo', 'etiqueta', 'dia'].forEach((k) => filtro[k] && p.set(k, filtro[k]));
    // Se anota en la dirección para que «atrás» devuelva a la misma búsqueda.
    history.replaceState(null, '', `#/notas${p.size ? `?${p}` : ''}`);
    pintar();
  }

  function pintar() {
    const vivas = almacen.vivas();
    const { estado, tipo, ...sinEstado } = filtro;
    const base = filtrar(vivas, sinEstado);
    const halladas = base.filter((n) => (!estado || n.estado === estado) && (!tipo || TIPOS[tipo].prueba(n)));
    // Lo que vuelve se lee como una agenda: primero lo más cercano.
    if (tipo === 'vuelve') halladas.sort((a, b) => a.vuelve.localeCompare(b.vuelve) || a.creada - b.creada);

    const foco = document.activeElement?.dataset?.filtro;
    const contenidos = Object.entries(TIPOS).map(([k, t]) => ({ k, ...t, total: base.filter(t.prueba).length })).filter((t) => t.total || t.k === tipo);
    estados.replaceChildren(...['', ...ORDEN_ESTADOS.filter((e) => e === estado || base.some((n) => n.estado === e))].map((e) => h('button', {
      type: 'button', class: 'etiqueta', 'aria-pressed': String(estado === e && (e !== '' || !tipo)), 'data-filtro': `e:${e}`,
      onclick: () => cambiar(e ? { estado: estado === e ? '' : e } : { estado: '', tipo: '' }),
    }, e && h('span', { class: `marca ${e}` }), e ? ESTADOS[e] : 'Todas',
    h('small', {}, String(e ? base.filter((n) => n.estado === e).length : base.length)))),
    ...contenidos.map((t) => h('button', {
      type: 'button', class: 'etiqueta', 'aria-pressed': String(t.k === tipo), 'data-filtro': `c:${t.k}`,
      onclick: () => cambiar({ tipo: t.k === tipo ? '' : t.k }),
    }, t.nombre, h('small', {}, String(t.total)))));

    // El filtro puesto queda a la vista aunque la fila sea más ancha que la pantalla.
    const puesto = [...estados.children].findLast((b) => b.getAttribute('aria-pressed') === 'true');
    if (puesto && puesto.offsetLeft + puesto.offsetWidth > estados.scrollLeft + estados.clientWidth) estados.scrollLeft = puesto.offsetLeft + puesto.offsetWidth - estados.clientWidth + 16;

    const conteo = contar(vivas);
    const activa = conteo.find((c) => c.clave === clave(filtro.etiqueta));
    const orden = [...(activa ? [activa] : []), ...conteo.filter((c) => c !== activa)].slice(0, 30);
    etiquetas.hidden = !orden.length;
    etiquetas.replaceChildren(
      ...(filtro.dia ? [h('button', { type: 'button', class: 'etiqueta', 'aria-pressed': 'true', onclick: () => cambiar({ dia: '' }) }, nombreDia(desdeClave(filtro.dia)), h('small', {}, 'quitar'))] : []),
      ...orden.map((c) => h('button', {
        type: 'button', class: 'etiqueta', 'aria-pressed': String(c === activa), 'data-filtro': `t:${c.clave}`,
        onclick: () => cambiar({ etiqueta: c === activa ? '' : c.etiqueta }),
      }, `#${c.etiqueta}`, h('small', {}, String(c.total)))));
    if (filtro.dia) etiquetas.hidden = false;
    if (foco) raiz.querySelector(`[data-filtro="${CSS.escape(foco)}"]`)?.focus();

    const filtrando = filtro.consulta.trim() || estado || tipo || filtro.etiqueta || filtro.dia;
    cuenta.hidden = !filtrando || !halladas.length;
    cuenta.textContent = `${halladas.length} ${halladas.length === 1 ? 'nota' : 'notas'}`;

    const bloques = [];
    let dia = null;
    let ul;
    const fijadas = filtrando ? [] : halladas.filter((n) => n.fijada);
    if (fijadas.length) bloques.push(h('h2', {}, 'Fijadas'), h('ul', {}, fijadas.map((n) => filaNota(n, { conDia: true }))));
    // Las fotos se ven mejor juntas que en lista: cada una abre su nota.
    if (tipo === 'foto') {
      bloques.push(h('div', { class: 'galeria' }, halladas.slice(0, visibles).flatMap((n) => n.adjuntos.filter((a) => a.tipo === 'imagen').map((a) =>
        h('a', { href: `#/nota/${encodeURIComponent(n.id)}`, 'aria-label': `Foto de ${nombreDia(n.creada)}` }, miniatura(a))))));
    }
    for (const n of tipo === 'foto' ? [] : halladas.slice(0, visibles)) {
      if (fijadas.includes(n)) continue;
      const suyo = tipo === 'vuelve' ? Math.max(desdeClave(n.vuelve), desdeClave(claveDia(Date.now()))) : inicioDia(n.creada);
      if (suyo !== dia) {
        dia = suyo;
        ul = h('ul');
        bloques.push(h('h2', {}, nombreDia(dia)), ul);
      }
      ul.append(filaNota(n, { conDia: tipo === 'vuelve' }));
    }
    if (!halladas.length) {
      bloques.push(h('p', { class: 'nota-suave' }, filtrando
        ? 'Ninguna nota coincide. Prueba con menos palabras o quita un filtro.'
        : 'Aquí aparecerán tus notas, de la más nueva a la más vieja.'));
      if (!vivas.length) bloques.push(h('p', { class: 'acciones' }, h('a', { class: 'boton principal', href: '#/' }, 'Escribir la primera'), h('a', { class: 'boton', href: '#/importar' }, 'Importar de WhatsApp')));
    }
    lista.replaceChildren(...bloques);
    resaltar(lista, filtro.consulta);
    final.replaceChildren(...(halladas.length > visibles
      ? [h('button', { type: 'button', class: 'boton', onclick: () => { visibles += PAGINA; pintar(); } }, 'Ver más')] : []));
  }

  // Al acercarse al final se cargan más, sin tener que tocar el botón.
  const vigia = new IntersectionObserver((e) => {
    if (e[0].isIntersecting && final.childElementCount) { visibles += PAGINA; pintar(); }
  }, { rootMargin: '600px' });

  raiz.replaceChildren(h('h1', { hidden: true }, 'Notas'), h('div', { class: 'buscador' }, buscar), h('div', { class: 'filtros' }, estados, etiquetas), cuenta, lista, final);
  pintar();
  vigia.observe(final);
  return { pintar, cerrar: () => { vigia.disconnect(); quitarResaltado(); } };
}
