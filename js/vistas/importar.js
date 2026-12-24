// Importar de WhatsApp: siempre se ve cómo quedaron las fechas antes de guardar.
import * as almacen from '../almacen.js';
import { hora, nombreDia } from '../fechas.js';
import { selectorEstado, avisar, h, intentar } from '../ui.js';
import { aNotas, leerChat } from '../whatsapp.js';
import { leerZip } from '../zip.js';

let recibido = null; // archivo que llegó con «Compartir»
export const recibirArchivo = (f) => { recibido = f; };

async function textoDe(archivo) {
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const [chat] = await leerZip(bytes, (n) => /\.txt$/i.test(n));
    if (!chat) throw new Error('Ese .zip no trae un chat (.txt).');
    return chat.contenido;
  }
  return new TextDecoder().decode(bytes);
}

export function vistaImportar(raiz) {
  let texto = '';
  let orden = 'auto';
  let estado = 'abierta';
  let excluidos = new Set();
  let etiqueta = '';
  let reloj;

  const pegar = h('textarea', {
    class: 'campo', rows: 5, 'aria-label': 'Pega aquí el chat', placeholder: 'Pega aquí el chat',
    oninput: () => { clearTimeout(reloj); reloj = setTimeout(() => usar(pegar.value), 250); },
  });
  const archivo = h('input', { type: 'file', accept: '.txt,.zip,text/plain,application/zip', class: 'campo', 'aria-label': 'Archivo del chat', onchange: () => archivo.files[0] && abrir(archivo.files[0]) });
  const previa = h('div', { class: 'vista', 'aria-live': 'polite' });

  function usar(t) { texto = t; orden = 'auto'; excluidos = new Set(); pintarPrevia(); }
  const abrir = intentar(async (f) => {
    const t = await textoDe(f);
    pegar.value = '';
    usar(t);
    previa.scrollIntoView({ block: 'start' });
  });

  function pintarPrevia() {
    if (!texto.trim()) { previa.replaceChildren(); return; }
    const r = leerChat(texto, { orden });
    if (!r.mensajes.length) {
      previa.replaceChildren(h('p', { class: 'error' }, 'No encuentro mensajes con fecha y hora. Copia el chat exportado completo, o elige el archivo que creó WhatsApp.'));
      return;
    }
    const elegidos = r.mensajes.filter((m) => !excluidos.has(m.autor));
    const { multimedia, eliminados, sistema, sueltas } = r.omitidos;
    const fuera = [
      multimedia && `${multimedia} fotos, audios u otros archivos`, eliminados && `${eliminados} mensajes que ya habías eliminado`,
      sistema.length && `${sistema.length} avisos de WhatsApp`, sueltas.length && `${sueltas.length} líneas sin fecha al comienzo`,
    ].filter(Boolean);
    const muestra = (m) => h('div', {}, h('small', { class: 'nota-suave' }, `${nombreDia(m.fecha)}, ${hora(m.fecha)}`), h('p', {}, m.texto));
    previa.replaceChildren(
      h('h2', {}, `${elegidos.length} ${elegidos.length === 1 ? 'mensaje' : 'mensajes'} para importar`),
      h('label', { class: 'campo-con-titulo' }, h('span', {}, 'Orden de las fechas'),
        h('select', { class: 'campo', onchange: (e) => { orden = e.target.value; pintarPrevia(); } },
          h('option', { value: 'dma', selected: r.orden === 'dma' }, 'Día/mes/año'), h('option', { value: 'mda', selected: r.orden === 'mda' }, 'Mes/día/año'))),
      h('p', { class: r.seguro ? 'nota-suave' : 'error' }, r.seguro
        ? 'Lo deduje del chat. Confirma que estas fechas sean correctas:'
        : 'El chat no permite saber si va primero el día o el mes. Revisa estas fechas y cambia el orden si no son correctas:'),
      h('div', { class: 'muestra' }, [...new Set([elegidos[0], elegidos.at(-1)])].filter(Boolean).map(muestra)),
      r.autores.length < 2 ? '' : h('fieldset', { class: 'campo' }, h('legend', {}, 'De quién importar'),
        r.autores.map((a) => h('label', { class: 'opcion' }, h('input', {
          type: 'checkbox', checked: !excluidos.has(a),
          onchange: (e) => { if (e.target.checked) excluidos.delete(a); else excluidos.add(a); pintarPrevia(); },
        }), `${a} (${r.mensajes.filter((m) => m.autor === a).length})`))),
      h('div', { class: 'campo-con-titulo' }, h('span', {}, 'Estado de las notas importadas'), selectorEstado(estado, (e) => { estado = e; })),
      h('label', { class: 'campo-con-titulo' }, h('span', {}, 'Etiqueta para todas (opcional)'),
        h('input', { class: 'campo', value: etiqueta, placeholder: '#whatsapp', autocapitalize: 'none', oninput: (e) => { etiqueta = e.target.value; } })),
      fuera.length ? h('p', { class: 'nota-suave' }, `No se importan: ${fuera.join(', ')}.`) : '',
      h('div', { class: 'acciones' }, h('button', {
        type: 'button', class: 'boton principal', disabled: !elegidos.length,
        onclick: intentar(async (e) => {
          e.currentTarget.disabled = true;
          // Los ids se calculan con el chat completo, para que elegir autores no los cambie.
          const notas = aNotas(r.mensajes, { estado, etiqueta }).filter((_, i) => !excluidos.has(r.mensajes[i].autor));
          const nuevas = notas.filter((n) => !almacen.obtener(n.id));
          if (nuevas.length) await almacen.guardar(nuevas);
          resultado(nuevas, notas.length - nuevas.length);
        }),
      }, `Importar ${elegidos.length}`)));
  }

  function resultado(nuevas, repetidas) {
    const sinEtiqueta = nuevas.filter((n) => !n.etiquetas.length).length;
    raiz.replaceChildren(
      h('h1', {}, nuevas.length ? `${nuevas.length} ${nuevas.length === 1 ? 'nota importada' : 'notas importadas'}` : 'No había nada nuevo'),
      repetidas ? h('p', {}, `${repetidas} ya estaban en tu cuaderno y no se duplicaron.`) : '',
      sinEtiqueta ? h('p', {}, `${sinEtiqueta} no tienen etiqueta. Puedes ponérselas una por una en ratos libres; igual ya aparecen en la búsqueda.`) : '',
      h('div', { class: 'acciones' }, h('a', { class: 'boton principal', href: '#/notas' }, 'Ver mis notas'),
        sinEtiqueta ? h('a', { class: 'boton', href: '#/ordenar' }, 'Ordenar') : '',
        nuevas.length ? h('button', { type: 'button', class: 'boton texto peligro', onclick: intentar(async () => {
          await almacen.eliminar(nuevas.map((n) => n.id));
          avisar('Importación deshecha');
          vistaImportar(raiz);
        }) }, 'Deshacer importación') : ''));
    scrollTo(0, 0);
  }

  raiz.replaceChildren(
    h('h1', {}, 'Importar de WhatsApp'),
    h('p', {}, 'En WhatsApp abre el chat contigo, toca los tres puntos, Más, Exportar chat, Sin archivos. Con Cuaderno instalado, elígelo en la lista de apps; si no, guarda el archivo y búscalo aquí.'),
    h('label', { class: 'campo-con-titulo' }, h('span', {}, 'Archivo .txt o .zip'), archivo),
    h('label', { class: 'campo-con-titulo' }, h('span', {}, 'O pega el texto'), pegar), previa);
  if (recibido) { const f = recibido; recibido = null; abrir(f); }
  return {};
}
