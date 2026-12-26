// La lista de notas: búsqueda, dos grupos, filtros y selección de varias. Con miles de notas
// solo se dibuja lo que hace falta: cada fila se conserva mientras su nota no cambie, así
// que cambiar un estado redibuja una fila y no la lista.
import * as almacen from '../almacen.js';
import { ajustes, derivado } from '../almacen.js';
import { ponerEtiquetas, renombrarEtiqueta } from '../acciones.js';
import { miniatura } from '../adjuntos.js';
import { soltarAviso } from '../avisos.js';
import { TIPOS, filtrar } from '../busqueda.js';
import { contar, clave } from '../etiquetas.js';
import { claveDia, desdeClave, inicioDia, nombreDia } from '../fechas.js';
import { cuantasUnidas, filaNota } from '../fila.js';
import { h } from '../h.js';
import { icono } from '../iconos.js';
import { ESTADOS, GRUPOS, ORDEN_ESTADOS, REFLEXION, enBreve, esReflexion, grupoDe } from '../notas.js';
import { palabrasBuscadas, quitarResaltado, resaltar } from '../resaltar.js';
import { crearSeleccion } from '../seleccion.js';
import { etiquetaDe, formasDe, hablaDe, raiz as raizDe } from '../temas.js';
import { segmentos } from '../ui.js';

const PAGINA = 60;
const CLAVES = ['grupo', 'estado', 'tipo', 'etiqueta', 'dia', 'tema', 'con'];

const etiquetasDe = {
  '': derivado(() => contar(almacen.vivas())),
  reflexion: derivado(() => contar(almacen.vivas().filter(esReflexion)).filter((c) => c.clave !== REFLEXION)),
  nota: derivado(() => contar(almacen.vivas().filter((n) => !esReflexion(n)))),
};

/** Deja en `padre` exactamente esos hijos, moviendo lo menos posible. */
function acomodar(padre, hijos) {
  const quedan = new Set(hijos);
  const sobran = [...padre.children].filter((x) => !quedan.has(x));
  // Quitar cientos de a uno es lento: si se va casi todo, se cambia de una vez.
  if (sobran.length > 20 && sobran.length > hijos.length) { padre.replaceChildren(...hijos); return; }
  sobran.forEach((x) => x.remove());
  let actual = padre.firstElementChild;
  for (const x of hijos) {
    if (x === actual) actual = actual.nextElementSibling;
    else padre.insertBefore(x, actual);
  }
}

export function vistaNotas(raiz, parametros) {
  const leer = (k) => parametros.get(k) ?? '';
  const permitido = (k, donde) => (Object.hasOwn(donde, leer(k)) ? leer(k) : '');
  const filtro = {
    consulta: leer('q'),
    estado: permitido('estado', ESTADOS),
    etiqueta: leer('etiqueta'),
    tipo: permitido('tipo', TIPOS),
    dia: desdeClave(leer('dia')) ? leer('dia') : '',
    tema: leer('tema'),
    con: leer('con'), // una nota y todas las que van con ella
    grupo: permitido('grupo', GRUPOS),
  };
  // Sin nada pedido se abre el grupo que se estaba usando. El estado y los temas son de las reflexiones.
  if (!parametros.size && Object.hasOwn(GRUPOS, ajustes.leer('grupo', ''))) filtro.grupo = ajustes.leer('grupo');
  if (filtro.estado || filtro.tema) filtro.grupo = 'reflexion';
  let visibles = PAGINA;
  let halladas = [];

  const buscar = h('input', {
    class: 'campo', type: 'search', value: filtro.consulta, id: 'buscar', enterkeyhint: 'search',
    placeholder: 'Buscar palabras o #etiqueta', 'aria-label': 'Buscar en tus notas', autocomplete: 'off',
    oninput: () => cambiar({ consulta: buscar.value }),
  });
  const cuentas = new Map(['', ...Object.keys(GRUPOS)].map((g) => [g, h('small')]));
  const grupos = segmentos('Qué notas ver', [['', 'Todo', cuentas.get('')], ...Object.entries(GRUPOS).map(([g, nombre]) => [g, nombre, cuentas.get(g)])], filtro.grupo, (g) => {
    ajustes.poner('grupo', g);
    cambiar({ grupo: g, tema: '', ...(g === 'nota' ? { estado: '' } : {}) });
    scrollTo(0, 0);
  });
  grupos.classList.add('grupos');
  const estados = h('div', { class: 'fila-etiquetas', role: 'group', 'aria-label': 'Filtrar por estado y contenido' });
  const etiquetas = h('div', { class: 'fila-etiquetas', role: 'group', 'aria-label': 'Filtrar por etiqueta' });
  const cuenta = h('p', { class: 'nota-suave', role: 'status' });
  const verTemas = h('a', { class: 'boton texto', href: '#/temas' }, icono('temas'), 'Temas');
  const elegir = h('button', { type: 'button', class: 'boton texto', onclick: () => seleccion.empezar() }, icono('elegir'), 'Seleccionar');
  const renombrar = h('button', { type: 'button', class: 'boton texto', onclick: async () => { const nueva = await renombrarEtiqueta(filtro.etiqueta); if (nueva) cambiar({ etiqueta: nueva }, { conAviso: true }); } }, icono('etiqueta'), 'Renombrar');
  const encabezado = h('div', { class: 'encabezado-lista' }, cuenta, verTemas, renombrar, elegir);
  const cajaTema = h('div', { class: 'tema-abierto', hidden: true });
  const lista = h('div', { class: 'lista' });
  const final = h('div');
  const buscador = h('div', { class: 'buscador' }, buscar);
  const filtros = h('div', { class: 'filtros' }, grupos, estados, etiquetas);
  const seleccion = crearSeleccion({ lista, halladas: () => halladas, resto: [buscador, filtros, encabezado, cajaTema] });

  function cambiar(cambios, { conAviso = false } = {}) {
    Object.assign(filtro, cambios);
    visibles = PAGINA;
    const p = new URLSearchParams();
    if (filtro.consulta) p.set('q', filtro.consulta);
    CLAVES.forEach((k) => filtro[k] && p.set(k, filtro[k]));
    // Se anota en la dirección para que «atrás» devuelva a la misma búsqueda.
    history.replaceState(null, '', `#/notas${p.size ? `?${p}` : ''}`);
    if (!conAviso) soltarAviso();
    pintar();
  }

  // Los botones de los filtros solo se rehacen si cambia lo que dicen.
  const dichos = new Map();
  function pintarFichas(caja, fichas) {
    const firma = JSON.stringify(fichas.map(({ accion, ...f }) => f));
    if (dichos.get(caja) !== firma) {
      dichos.set(caja, firma);
      const foco = document.activeElement?.dataset?.filtro;
      caja.replaceChildren(...fichas.map((f) => h('button', { type: 'button', class: 'etiqueta', 'aria-pressed': String(f.puesta), 'data-filtro': f.id },
        f.marca && h('span', { class: `marca ${f.marca}` }), f.texto, h('small', {}, f.nota))));
      if (foco) caja.querySelector(`[data-filtro="${CSS.escape(foco)}"]`)?.focus();
      // El filtro puesto queda a la vista aunque la fila sea más ancha que la pantalla.
      const puesto = [...caja.children].findLast((b) => b.getAttribute('aria-pressed') === 'true');
      if (puesto && puesto.offsetLeft + puesto.offsetWidth > caja.scrollLeft + caja.clientWidth) caja.scrollLeft = puesto.offsetLeft + puesto.offsetWidth - caja.clientWidth + 16;
    }
    [...caja.children].forEach((b, i) => { b.onclick = fichas[i].accion; });
    caja.hidden = !fichas.length;
  }

  function pintarFiltros(base) {
    const { estado, tipo, grupo } = filtro;
    const reflexiones = base.filter(esReflexion);
    const porEstado = grupo === 'nota' ? [] : ORDEN_ESTADOS.map((e) => ({ e, total: reflexiones.filter((n) => n.estado === e).length })).filter(({ e, total }) => total || e === estado);
    const porTipo = Object.entries(TIPOS).map(([k, t]) => ({ k, nombre: t.nombre, total: base.filter(t.prueba).length })).filter((t) => t.total || t.k === tipo);
    pintarFichas(estados, !porEstado.length && !porTipo.length ? [] : [
      { id: 'e:', texto: 'Todas', nota: String(base.length), puesta: !estado && !tipo, accion: () => cambiar({ estado: '', tipo: '' }) },
      ...porEstado.map(({ e, total }) => ({ id: `e:${e}`, marca: e, texto: ESTADOS[e], nota: String(total), puesta: e === estado, accion: () => cambiar({ estado: e === estado ? '' : e }) })),
      ...porTipo.map(({ k, nombre, total }) => ({ id: `c:${k}`, texto: nombre, nota: String(total), puesta: k === tipo, accion: () => cambiar({ tipo: k === tipo ? '' : k }) })),
    ]);
    const conteo = etiquetasDe[grupo]();
    const activa = conteo.find((c) => c.clave === clave(filtro.etiqueta)) ?? (filtro.etiqueta ? { clave: clave(filtro.etiqueta), etiqueta: filtro.etiqueta, total: 0 } : null);
    pintarFichas(etiquetas, [
      ...(filtro.dia ? [{ id: 'd:', texto: nombreDia(desdeClave(filtro.dia)), nota: 'quitar', puesta: true, accion: () => cambiar({ dia: '' }) }] : []),
      ...[...(activa ? [activa] : []), ...conteo.filter((c) => c.clave !== activa?.clave)].slice(0, 30).map((c) => ({
        id: `t:${c.clave}`, texto: `#${c.etiqueta}`, nota: String(c.total), puesta: c === activa, accion: () => cambiar({ etiqueta: c === activa ? '' : c.etiqueta }),
      })),
    ]);
  }

  /** Lo que encabeza un tema o un grupo de notas unidas. En un tema, ponerle su etiqueta a todas de una vez. */
  function pintarTema() {
    cajaTema.hidden = !filtro.tema && !filtro.con;
    if (filtro.con) {
      const centro = almacen.obtener(filtro.con);
      cajaTema.replaceChildren(
        h('div', { class: 'cabecera' }, h('h1', {}, 'Van juntas'),
          h('button', { type: 'button', class: 'boton-icono', 'aria-label': 'Ver todas las notas', onclick: () => cambiar({ con: '' }) }, icono('cerrar'))),
        h('p', { class: 'nota-suave' }, centro ? 'De la más vieja a la más nueva. Para dejarlas en una sola, toca Seleccionar, Todas y Unir.' : 'Esa nota ya no existe.'),
        centro ? h('p', { class: 'breve' }, enBreve(centro)) : '');
      return;
    }
    if (!filtro.tema) return;
    const nombre = formasDe(almacen.vivas(), filtro.tema)[0] ?? filtro.tema;
    const etiqueta = etiquetaDe(almacen.vivas(), filtro.tema);
    const sin = halladas.filter((n) => !n.etiquetas.some((e) => raizDe(e) === filtro.tema));
    cajaTema.replaceChildren(
      h('div', { class: 'cabecera' }, h('h1', {}, `Hablan de «${nombre}»`),
        h('button', { type: 'button', class: 'boton-icono', 'aria-label': 'Quitar el tema', onclick: () => cambiar({ tema: '' }) }, icono('cerrar'))),
      h('p', { class: 'nota-suave' }, 'De la más vieja a la más nueva, para leer cómo fue cambiando la idea.'),
      sin.length ? h('button', { type: 'button', class: 'boton principal', onclick: () => ponerEtiquetas(sin.map((n) => n.id), { poner: [etiqueta], quitar: [] }) },
        sin.length === 1 ? `Poner #${etiqueta} a la que falta` : `Poner #${etiqueta} a ${sin.length === halladas.length ? `las ${sin.length}` : `las ${sin.length} que faltan`}`)
        : h('p', {}, `Todas tienen ya #${etiqueta}.`));
  }

  // --- Las filas ---
  let filas = new Map(); // id -> { nota, conDia, li }
  let dias = new Map(); // día -> { titulo, ul }
  function fila(n, conDia) {
    const previa = filas.get(n.id);
    const unidas = cuantasUnidas(n); // puede cambiar aunque la nota sea la misma
    if (previa?.nota === n && previa.conDia === conDia && previa.unidas === unidas) return previa.li;
    const li = filaNota(n, { conDia });
    seleccion.pintarFila(li);
    filas.set(n.id, { nota: n, conDia, unidas, li });
    // Si el foco estaba en la fila que se reemplaza, pasa a la nueva.
    if (previa?.li.contains(document.activeElement)) {
      const donde = document.activeElement.classList[0];
      requestAnimationFrame(() => (donde && li.querySelector(`.${donde}`))?.focus({ preventScroll: true }));
    }
    return li;
  }
  function bloque(id, titulo, notas, conDia) {
    if (!dias.has(id)) dias.set(id, { titulo: h('h2'), ul: h('ul') });
    const b = dias.get(id);
    if (b.titulo.textContent !== titulo) b.titulo.textContent = titulo;
    acomodar(b.ul, notas.map((n) => fila(n, conDia)));
    return [b.titulo, b.ul];
  }
  /** Las filas que ya no están en pantalla se sueltan cuando son muchas. */
  function olvidarSobrantes() {
    if (filas.size < visibles + 400) return;
    filas = new Map([...filas].filter(([, f]) => f.li.isConnected));
    dias = new Map([...dias].filter(([, d]) => d.ul.isConnected));
  }

  function pintar(cambio) {
    if (cambio?.nuevoDia) { filas.clear(); dias.clear(); }
    const vivas = almacen.vivas();
    const { estado, tipo, grupo, con, ...comunes } = filtro;
    const unidas = con && almacen.lazos().juntas(con);
    const deTodo = filtrar(con ? vivas.filter((n) => n.id === con || unidas.has(n.id)) : vivas, comunes);
    const base = grupo ? deTodo.filter((n) => grupoDe(n) === grupo) : deTodo;
    halladas = estado || tipo ? filtrar(base, { estado, tipo }) : base;
    // Lo que vuelve se lee como una agenda: primero lo más cercano. Un tema, desde su origen.
    if (tipo === 'vuelve') halladas = [...halladas].sort((a, b) => a.vuelve.localeCompare(b.vuelve) || a.creada - b.creada);
    else if (filtro.tema || con) halladas = [...halladas].reverse();

    const enReflexiones = deTodo.filter(esReflexion).length;
    cuentas.get('').textContent = String(deTodo.length);
    cuentas.get('reflexion').textContent = String(enReflexiones);
    cuentas.get('nota').textContent = String(deTodo.length - enReflexiones);
    grupos.poner(grupo);
    pintarFiltros(base);
    pintarTema();

    const filtrando = filtro.consulta.trim() || estado || tipo || filtro.etiqueta || filtro.dia || filtro.tema || con;
    encabezado.hidden = !halladas.length;
    verTemas.hidden = grupo !== 'reflexion' || Boolean(filtrando);
    renombrar.hidden = !filtro.etiqueta || clave(filtro.etiqueta) === REFLEXION;
    const [una, varias] = grupo === 'reflexion' ? ['reflexión', 'reflexiones'] : ['nota', 'notas'];
    cuenta.textContent = grupo === 'nota' && !filtrando ? 'El farol pasa una nota a Reflexiones.' : `${halladas.length} ${halladas.length === 1 ? una : varias}`;

    const bloques = [];
    const enPantalla = halladas.slice(0, visibles);
    const fijadas = filtrando ? [] : halladas.filter((n) => n.fijada);
    if (fijadas.length) bloques.push(...bloque('fijadas', 'Fijadas', fijadas, true));
    if (tipo === 'foto') {
      // Las fotos se ven mejor juntas que en lista: cada una abre su nota.
      bloques.push(h('div', { class: 'galeria' }, enPantalla.flatMap((n) => n.adjuntos.filter((a) => a.tipo === 'imagen').map((a) =>
        h('a', { href: `#/nota/${encodeURIComponent(n.id)}`, 'aria-label': `Foto de ${nombreDia(n.creada)}` }, miniatura(a))))));
    } else {
      const porDia = new Map();
      const hoy = desdeClave(claveDia(Date.now()));
      for (const n of enPantalla) {
        if (n.fijada && fijadas.length) continue;
        const suyo = tipo === 'vuelve' ? Math.max(desdeClave(n.vuelve), hoy) : inicioDia(n.creada);
        if (!porDia.has(suyo)) porDia.set(suyo, []);
        porDia.get(suyo).push(n);
      }
      porDia.forEach((notas, d) => bloques.push(...bloque(d, nombreDia(d), notas, tipo === 'vuelve')));
    }
    if (!halladas.length) {
      const enElOtro = grupo && deTodo.length ? `Hay ${deTodo.length} en ${GRUPOS[grupo === 'nota' ? 'reflexion' : 'nota']}.` : '';
      bloques.push(h('p', { class: 'nota-suave vacio' }, filtrando
        ? `Ninguna nota coincide. ${enElOtro || 'Prueba con menos palabras o quita un filtro.'}`
        : grupo === 'reflexion' && vivas.length ? 'Todavía no hay reflexiones. Son las notas con la etiqueta #reflexion: en Notas y datos, toca el farol de las que lo sean.'
          : grupo && vivas.length ? 'Todo lo que tienes son reflexiones.' : 'Aquí aparecerán tus notas, de la más nueva a la más vieja.'));
      if (enElOtro) bloques.push(h('button', { type: 'button', class: 'boton', onclick: () => cambiar({ grupo: '', estado: '', tema: '' }) }, 'Buscar en todo'));
      if (!vivas.length) bloques.push(h('p', { class: 'acciones' }, h('a', { class: 'boton principal', href: '#/' }, 'Escribir la primera'), h('a', { class: 'boton', href: '#/importar' }, 'Importar de WhatsApp')));
    }
    acomodar(lista, bloques);
    olvidarSobrantes();
    resaltar(lista, [...palabrasBuscadas(filtro.consulta), ...(filtro.tema ? formasDe(halladas, filtro.tema).map((f) => f.normalize('NFD').replace(/\p{M}/gu, '')) : [])]);
    if (halladas.length > visibles !== Boolean(final.childElementCount)) {
      final.replaceChildren(...(halladas.length > visibles ? [h('button', { type: 'button', class: 'boton', onclick: masNotas }, 'Ver más')] : []));
    }
    if (seleccion.activa()) seleccion.pintar();
  }

  // Al acercarse al final se añaden más, sin tener que tocar el botón y sin tocar las que ya están.
  function masNotas() { visibles += PAGINA; pintar(); }
  const cerca = () => final.isConnected && final.childElementCount && final.getBoundingClientRect().top < innerHeight + 900;
  const vigia = new IntersectionObserver((e) => {
    if (!e[0].isIntersecting) return;
    const seguir = () => { if (cerca()) { masNotas(); requestAnimationFrame(seguir); } };
    seguir();
  }, { rootMargin: '900px' });

  // --- Volver al mismo punto ---
  const todasLasFilas = () => [...lista.querySelectorAll('.nota[data-id]')];
  /** La primera fila a la vista y a qué altura estaba. */
  function lugar() {
    const tope = buscador.getBoundingClientRect().bottom;
    const f = scrollY < 5 ? null : todasLasFilas().find((li) => li.getBoundingClientRect().bottom > tope);
    return f ? { id: f.dataset.id, y: Math.round(f.getBoundingClientRect().top), puesto: halladas.findIndex((n) => n.id === f.dataset.id), visibles } : { visibles };
  }
  function irA(donde) {
    if (!donde?.id) { scrollTo(0, 0); return; }
    // Si esa nota ya no está en este filtro, sirve la que quedó en su puesto.
    const puesto = halladas.findIndex((n) => n.id === donde.id);
    const n = halladas[puesto >= 0 ? puesto : Math.min(donde.puesto, halladas.length - 1)];
    const necesarias = Math.max(donde.visibles, puesto + 20);
    if (necesarias > visibles) { visibles = necesarias; pintar(); }
    // Las filas lejanas tienen un alto estimado que se corrige al acercarse: se ajusta hasta que
    // la fila quede quieta en su sitio, o hasta que el dedo tome el mando.
    let quietas = 0;
    let vueltas = 0;
    let suelta = false;
    const soltar = () => { suelta = true; };
    addEventListener('pointerdown', soltar, { once: true });
    const colocar = () => {
      const li = n && filas.get(n.id)?.li;
      if (suelta || !li?.isConnected || vueltas++ > 30) { removeEventListener('pointerdown', soltar); return; }
      const falta = li.getBoundingClientRect().top - donde.y;
      if (Math.abs(falta) > 1) { quietas = 0; scrollBy({ top: falta, behavior: 'instant' }); } else quietas += 1;
      if (quietas < 3) requestAnimationFrame(colocar); else removeEventListener('pointerdown', soltar);
    };
    colocar();
  }
  // Antes de abrir una nota se anota el lugar en el historial: sirve aunque Android cierre la app.
  const anotarLugar = (e) => {
    if (seleccion.activa() || !e.target.closest('.nota, .galeria')) return;
    history.replaceState({ ...history.state, lugar: lugar() }, '');
  };
  lista.addEventListener('click', anotarLugar, true);

  raiz.replaceChildren(h('h1', { class: 'oculto' }, 'Notas'), buscador, filtros, cajaTema, encabezado, lista, final);
  pintar();
  vigia.observe(final);
  return {
    pintar,
    lugar: irA,
    cerrar: () => { vigia.disconnect(); seleccion.cerrar(); quitarResaltado(); },
    pausar: () => quitarResaltado(),
  };
}
