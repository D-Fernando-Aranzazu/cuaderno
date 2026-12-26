// Elegir varias notas de una lista: mantener presionada una para empezar, tocar las demás
// y actuar sobre todas. El botón atrás de Android sale, como en el resto del celular.
import { conectarEntreSi, desconectarEntreSi, ponerEstado, ponerEtiquetas, ponerGrupo, tirar, unirNotas } from './acciones.js';
import { soltarAviso } from './avisos.js';
import { h } from './h.js';
import { icono } from './iconos.js';
import { esReflexion } from './notas.js';
import { elegirEtiquetas, menu, opcionesEstado } from './ui.js';

const PRESION = 450; // ms: lo que Android considera mantener presionado
const TEMBLOR = 10; // px que puede moverse el dedo sin que sea un desplazamiento

/**
 * lista: el elemento con las filas (`.nota[data-id]`). halladas(): las notas del filtro, también
 * las que aún no se han dibujado. resto: lo que debe quedar quieto mientras se elige.
 */
export function crearSeleccion({ lista, halladas, resto }) {
  const elegidas = new Set();
  let activa = false;
  let ultima = null; // desde aquí se elige un tramo
  let enHistorial = false;
  let presion = null;
  let tragarClic = false; // el dedo que mantuvo presionado no debe además «tocar»

  const cuenta = h('p', { role: 'status' });
  const todas = h('button', { type: 'button', class: 'boton texto', onclick: () => {
    const ids = halladas().map((n) => n.id);
    if (elegidas.size === ids.length) elegidas.clear(); else ids.forEach((id) => elegidas.add(id));
    pintar();
  } });
  const arriba = h('div', { class: 'barra-elegidas', role: 'toolbar', 'aria-label': 'Notas seleccionadas', hidden: true },
    h('button', { type: 'button', class: 'boton-icono', 'aria-label': 'Salir de la selección', onclick: () => salir() }, icono('cerrar')), cuenta, todas);

  const lasElegidas = () => halladas().filter((n) => elegidas.has(n.id));
  const accion = (dibujo, nombre, hacer, clase = '') => h('button', { type: 'button', class: clase, onclick: async (e) => {
    const b = e.currentTarget;
    // Solo se sale cuando ya quedó guardado: si falla, lo elegido sigue elegido.
    if (await hacer(b, lasElegidas().map((n) => n.id))) salir();
  } }, icono(dibujo), h('span', {}, nombre));
  const botones = {
    estado: accion('estado', 'Estado', (b, ids) => new Promise((listo) => {
      menu(b, 'Estado', opcionesEstado(null, async (estado) => listo(await ponerEstado(ids, estado))));
    })),
    reflexion: accion('farol', 'Reflexión', (_, ids) => ponerGrupo(ids, 'reflexion')),
    nota: accion('hoja', 'Nota', (_, ids) => ponerGrupo(ids, 'nota')),
    etiqueta: accion('etiqueta', 'Etiquetas', async (_, ids) => {
      const cambios = await elegirEtiquetas(lasElegidas());
      return cambios && ponerEtiquetas(ids, cambios);
    }),
    unir: accion('lazo', 'Unir', (b, ids) => new Promise((listo) => {
      const opcion = (texto, dibujo, hacer) => ({ texto, dibujo: icono(dibujo), accion: async () => listo(await hacer(ids)) });
      menu(b, 'Unir', [opcion('Conectar entre sí', 'lazo', conectarEntreSi), opcion('Unir en una sola nota', 'hoja', unirNotas), opcion('Desconectar', 'cerrar', desconectarEntreSi)]);
    })),
    papelera: accion('papelera', 'Papelera', (_, ids) => tirar(ids), 'peligro'),
  };
  const abajo = h('div', { class: 'barra-acciones', role: 'toolbar', 'aria-label': 'Qué hacer con las seleccionadas', hidden: true }, Object.values(botones));

  const pintarFila = (li) => {
    if (activa) {
      li.setAttribute('role', 'checkbox');
      li.setAttribute('aria-checked', String(elegidas.has(li.dataset.id)));
      li.tabIndex = 0;
    } else { li.removeAttribute('role'); li.removeAttribute('aria-checked'); li.removeAttribute('tabindex'); }
  };

  function pintar() {
    document.body.classList.toggle('eligiendo', activa);
    lista.classList.toggle('eligiendo', activa);
    arriba.hidden = !activa;
    abajo.hidden = !activa;
    resto.forEach((e) => { e.inert = activa; });
    lista.querySelectorAll('.nota[data-id]').forEach(pintarFila);
    if (!activa) return;
    const notas = halladas();
    const vigentes = new Set(notas.map((n) => n.id));
    elegidas.forEach((id) => { if (!vigentes.has(id)) elegidas.delete(id); }); // cambiaron en otra ventana
    const suyas = lasElegidas();
    const reflexiones = suyas.filter(esReflexion).length;
    cuenta.textContent = suyas.length === 1 ? '1 seleccionada' : `${suyas.length} seleccionadas`;
    todas.textContent = suyas.length === notas.length && notas.length ? 'Ninguna' : `Todas (${notas.length})`;
    botones.estado.disabled = !reflexiones;
    botones.nota.disabled = !reflexiones;
    botones.reflexion.disabled = reflexiones === suyas.length;
    botones.etiqueta.disabled = !suyas.length;
    botones.unir.disabled = suyas.length < 2;
    botones.papelera.disabled = !suyas.length;
  }

  /** El paso atrás se anota al levantar el dedo: Chrome ignora los que nacen sin un toque terminado. */
  function anotarHistorial() {
    if (!activa || enHistorial) return;
    history.pushState({ ...history.state, seleccion: true }, '');
    enHistorial = true;
  }
  function entrar(id = null) {
    if (activa) return;
    activa = true;
    elegidas.clear();
    if (id) elegidas.add(id);
    ultima = id;
    soltarAviso();
    pintar();
  }
  function cerrar() {
    if (!activa) return;
    activa = false;
    enHistorial = false;
    elegidas.clear();
    pintar();
  }
  function salir() { if (enHistorial) history.back(); else cerrar(); }
  function alternar(id) {
    if (elegidas.has(id)) elegidas.delete(id); else elegidas.add(id);
    ultima = id;
    pintar();
  }
  /** Mantener presionada otra nota elige también todas las del medio. */
  function hasta(id) {
    const ids = halladas().map((n) => n.id);
    const [a, b] = [ids.indexOf(ultima), ids.indexOf(id)].sort((x, y) => x - y);
    ids.slice(Math.max(a, 0), b + 1).forEach((x) => elegidas.add(x));
    elegidas.add(id);
    ultima = id;
    pintar();
  }

  const soltarPresion = () => { clearTimeout(presion?.reloj); presion = null; };
  lista.addEventListener('pointerdown', (e) => {
    tragarClic = false;
    soltarPresion();
    const li = e.target.closest('.nota[data-id]');
    if (!li || e.pointerType === 'mouse' || !e.isPrimary || e.target.closest('input[type=range]')) return;
    const cumplir = () => {
      soltarPresion();
      tragarClic = true;
      navigator.vibrate?.(15);
      if (activa) hasta(li.dataset.id); else entrar(li.dataset.id);
    };
    presion = { x: e.clientX, y: e.clientY, cumplir, reloj: setTimeout(cumplir, PRESION) };
  });
  lista.addEventListener('pointermove', (e) => { if (presion && Math.hypot(e.clientX - presion.x, e.clientY - presion.y) > TEMBLOR) soltarPresion(); });
  lista.addEventListener('pointercancel', () => { soltarPresion(); anotarHistorial(); });
  lista.addEventListener('pointerup', () => { soltarPresion(); anotarHistorial(); });
  // Es la señal del propio Android de que se mantuvo presionado, y a veces llega antes que el reloj.
  // En vez del menú de Chrome para enlaces y fotos, empieza la selección. Con ratón se conserva.
  lista.addEventListener('contextmenu', (e) => {
    if (!presion && !tragarClic && !activa) return;
    e.preventDefault();
    presion?.cumplir();
  });
  lista.addEventListener('dragstart', (e) => e.preventDefault()); // Chrome arrastraría la foto o el enlace
  lista.addEventListener('click', (e) => {
    if (!activa && !tragarClic) return;
    e.preventDefault();
    e.stopPropagation();
    if (tragarClic) { tragarClic = false; return; }
    const li = e.target.closest('.nota[data-id]');
    if (li) alternar(li.dataset.id);
  }, true);
  lista.addEventListener('keydown', (e) => {
    if (!activa || (e.key !== ' ' && e.key !== 'Enter') || !e.target.matches('.nota')) return;
    e.preventDefault();
    alternar(e.target.dataset.id);
  });
  const alRetroceder = () => { if (activa && !history.state?.seleccion) cerrar(); };
  const alEscapar = (e) => { if (activa && e.key === 'Escape' && !document.querySelector('dialog[open], :popover-open')) salir(); };
  addEventListener('popstate', alRetroceder);
  addEventListener('keydown', alEscapar);
  document.body.append(arriba, abajo);

  return {
    activa: () => activa,
    empezar: () => { entrar(); anotarHistorial(); },
    pintar,
    pintarFila: (li) => { if (activa) pintarFila(li); },
    cerrar: () => {
      cerrar();
      removeEventListener('popstate', alRetroceder);
      removeEventListener('keydown', alEscapar);
      arriba.remove();
      abajo.remove();
    },
  };
}
