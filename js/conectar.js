// Elegir con qué notas se conecta una: primero las que se parecen, y buscando, cualquiera.
import * as almacen from './almacen.js';
import { filtrar } from './busqueda.js';
import { nombreDia } from './fechas.js';
import { h } from './h.js';
import { enBreve } from './notas.js';
import { parecidas } from './temas.js';
import { dialogo } from './ui.js';

const RESULTADOS = 20;

/** Devuelve { poner, quitar } con los ids que cambian, o null si se cancela. */
export const elegirConexiones = (id) => dialogo('Conectar con otras notas', (cerrar) => {
  const nota = almacen.obtener(id);
  const yaEstaban = new Set(almacen.lazos().conectadas(id).map((n) => n.id));
  const elegidas = new Set(yaEstaban);
  const sugeridas = parecidas(almacen.vivas(), nota, { evitar: new Set([...yaEstaban, ...almacen.lazos().juntas(id)]) });

  const cambios = () => ({ poner: [...elegidas].filter((x) => !yaEstaban.has(x)), quitar: [...yaEstaban].filter((x) => !elegidas.has(x)) });
  const guardar = h('button', { type: 'button', class: 'boton principal', onclick: () => cerrar(cambios()) }, 'Guardar');
  const revisar = () => { const { poner, quitar } = cambios(); guardar.disabled = !poner.length && !quitar.length; };

  const fila = (n, motivo = '') => h('li', {}, h('button', {
    type: 'button', role: 'checkbox', 'aria-checked': String(elegidas.has(n.id)),
    onclick: (e) => {
      if (elegidas.has(n.id)) elegidas.delete(n.id); else elegidas.add(n.id);
      e.currentTarget.setAttribute('aria-checked', String(elegidas.has(n.id)));
      revisar();
    },
  }, h('span', { class: 'breve' }, enBreve(n)), h('small', {}, [nombreDia(n.creada), motivo].filter(Boolean).join('. '))));
  const grupo = (titulo, filas) => (filas.length ? [h('p', { class: 'nota-suave' }, titulo), h('ul', { class: 'elegibles' }, filas)] : []);

  const resultados = h('div', { class: 'resultados' });
  const buscar = h('input', {
    class: 'campo', type: 'search', placeholder: 'Buscar otra nota', 'aria-label': 'Buscar otra nota', autocomplete: 'off', enterkeyhint: 'search', oninput: () => pintar(),
  });
  function pintar() {
    const consulta = buscar.value.trim();
    if (!consulta) {
      const conectadas = [...elegidas].map(almacen.obtener).filter((n) => n && !n.borrada);
      resultados.replaceChildren(...grupo('Conectadas', conectadas.map((n) => fila(n))),
        ...grupo('Se parecen a esta', sugeridas.filter(({ nota: n }) => !elegidas.has(n.id)).map(({ nota: n, comparte }) => fila(n, `También: ${comparte.join(', ')}`))));
      if (!resultados.childElementCount) resultados.replaceChildren(h('p', { class: 'nota-suave' }, 'No encontré notas parecidas. Búscala por una palabra o una #etiqueta.'));
      return;
    }
    const halladas = filtrar(almacen.vivas(), { consulta }).filter((n) => n.id !== id);
    resultados.replaceChildren(...(halladas.length ? grupo(halladas.length > RESULTADOS ? `Las ${RESULTADOS} más nuevas de ${halladas.length}. Escribe más para afinar` : 'Resultados', halladas.slice(0, RESULTADOS).map((n) => fila(n)))
      : [h('p', { class: 'nota-suave' }, 'Ninguna nota coincide.')]));
  }
  pintar();
  revisar();
  return [buscar, resultados, h('div', { class: 'acciones' }, guardar, h('button', { type: 'button', class: 'boton', onclick: () => cerrar(null) }, 'Cancelar'))];
});
