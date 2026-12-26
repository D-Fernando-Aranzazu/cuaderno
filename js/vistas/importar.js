// Importar de WhatsApp: siempre se ve cómo quedaron las fechas antes de guardar.
import { preparar, tipoArchivo } from '../adjuntos.js';
import * as almacen from '../almacen.js';
import { hora, nombreDia } from '../fechas.js';
import { avisar, confirmar, esperando, intentar } from '../avisos.js';
import { h } from '../h.js';
import { REFLEXION, conEtiquetas, esReflexion } from '../notas.js';
import { extraer } from '../etiquetas.js';
import { selectorEstado } from '../ui.js';
import { aNotas, leerChat } from '../whatsapp.js';
import { abrirZip } from '../zip.js';

let recibido = null; // archivos que llegaron con «Compartir»
export const recibirArchivo = (lista) => { recibido = lista; };

const nombreBase = (n) => n.split('/').pop();
// Los stickers son archivos .webp que empiezan por STK: no son ideas.
const sirve = (nombre) => tipoArchivo({ type: '', name: nombre }) && !/^STK|STICKER/i.test(nombre);

/** Acepta un .txt, un .zip o el .txt con sus fotos sueltas. Devuelve { texto, medios }. */
async function abrirChat(lista) {
  const medios = new Map(); // nombre -> función que entrega el archivo
  let chat = null;
  for (const f of lista) {
    const inicio = new Uint8Array(await f.slice(0, 2).arrayBuffer());
    if (inicio[0] === 0x50 && inicio[1] === 0x4b) {
      for (const e of await abrirZip(f)) {
        const nombre = nombreBase(e.nombre);
        if (/\.txt$/i.test(nombre)) chat ??= await e.leer();
        else if (sirve(nombre)) medios.set(nombre, e.leer);
      }
    } else if (/^text\/|^$/.test(f.type) && !tipoArchivo(f)) chat ??= f;
    else if (sirve(f.name)) medios.set(f.name, async () => f);
  }
  if (!chat) throw new Error('No encuentro el chat (.txt) en ese archivo.');
  return { texto: await chat.text(), medios };
}

export function vistaImportar(raiz) {
  let texto = '';
  let medios = new Map();
  let conMedios = true;
  let orden = 'auto';
  let estado = 'abierta';
  let excluidos = new Set();
  let etiqueta = '';
  let reloj;
  let abierta = true; // la importación sigue aunque se cambie de pantalla

  const pegar = h('textarea', {
    class: 'campo', rows: 5, 'aria-label': 'Pega aquí el chat', placeholder: 'Pega aquí el chat',
    oninput: () => { clearTimeout(reloj); reloj = setTimeout(() => usar(pegar.value), 250); },
  });
  const archivo = h('input', { type: 'file', accept: '.txt,.zip,text/plain,application/zip', class: 'campo', 'aria-label': 'Archivo del chat', onchange: () => archivo.files.length && abrir([...archivo.files]) });
  const previa = h('div', { class: 'vista', 'aria-live': 'polite' });

  function usar(t, m = new Map()) { texto = t; medios = m; orden = 'auto'; excluidos = new Set(); pintarPrevia(); }
  const abrir = intentar(async (lista) => {
    const chat = await abrirChat(lista);
    pegar.value = '';
    usar(chat.texto, chat.medios);
    previa.scrollIntoView({ block: 'start' });
  });

  function pintarPrevia() {
    if (!texto.trim()) { previa.replaceChildren(); return; }
    const r = leerChat(texto, { orden, archivos: conMedios ? new Set(medios.keys()) : undefined });
    if (!r.mensajes.length) {
      previa.replaceChildren(h('p', { class: 'error' }, 'No encuentro mensajes con fecha y hora. Copia el chat exportado completo, o elige el archivo que creó WhatsApp.'));
      return;
    }
    const elegidos = r.mensajes.filter((m) => !excluidos.has(m.autor));
    const { multimedia, eliminados, sistema, sueltas } = r.omitidos;
    const fuera = [
      multimedia && `${multimedia} archivos que no vienen en la exportación o no son fotos ni audios`, eliminados && `${eliminados} mensajes que ya habías eliminado`,
      sistema.length && `${sistema.length} avisos de WhatsApp`, sueltas.length && `${sueltas.length} líneas sin fecha al comienzo`,
    ].filter(Boolean);
    const muestra = (m) => h('div', {}, h('small', { class: 'nota-suave' }, `${nombreDia(m.fecha)}, ${hora(m.fecha)}`), h('p', {}, m.texto || (tipoArchivo({ type: '', name: m.archivo }) === 'audio' ? 'Audio' : 'Foto')));
    // El estado es solo de las que lleven #reflexion, en su texto o por la etiqueta para todas.
    const cajaEstado = h('div', { class: 'campo-con-titulo' });
    const revisarEstado = () => {
      const cuantas = elegidos.filter((m) => esReflexion({ etiquetas: extraer(conEtiquetas(m.texto, etiqueta.trim().split(/[\s,]+/).filter(Boolean))) })).length;
      cajaEstado.replaceChildren(...(cuantas ? [h('span', {}, cuantas === elegidos.length ? 'Todas son reflexiones. ¿En qué estado?' : `${cuantas} ${cuantas === 1 ? 'es reflexión' : 'son reflexiones'}. ¿En qué estado?`), selectorEstado(estado, (e) => { estado = e; })]
        : [h('p', { class: 'nota-suave' }, `Entran como simples notas. Las que lleven #${REFLEXION} entran como reflexiones.`)]));
    };
    revisarEstado();
    const cuantosMedios = elegidos.filter((m) => m.archivo).length;
    previa.replaceChildren(
      h('h2', {}, `${elegidos.length} ${elegidos.length === 1 ? 'mensaje' : 'mensajes'} para importar`),
      medios.size ? h('label', { class: 'opcion' }, h('input', { type: 'checkbox', checked: conMedios, onchange: (e) => { conMedios = e.target.checked; pintarPrevia(); } }),
        h('span', {}, conMedios ? `Traer también ${cuantosMedios} fotos y audios` : 'Traer también las fotos y los audios')) : '',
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
      h('label', { class: 'campo-con-titulo' }, h('span', {}, 'Etiqueta para todas (opcional)'),
        h('input', { class: 'campo', value: etiqueta, placeholder: `#${REFLEXION}, #whatsapp`, autocapitalize: 'none', oninput: (e) => { etiqueta = e.target.value; revisarEstado(); } })),
      cajaEstado,
      fuera.length ? h('p', { class: 'nota-suave' }, `No se importan: ${fuera.join(', ')}.`) : '',
      h('div', { class: 'acciones' }, h('button', {
        type: 'button', class: 'boton principal', disabled: !elegidos.length,
        onclick: intentar(async (e) => {
          const boton = e.currentTarget;
          boton.disabled = true;
          // Con la pantalla apagada Android frena la importación.
          const pantalla = await navigator.wakeLock?.request('screen').catch(() => null);
          // Los ids se calculan con el chat completo, para que elegir autores no los cambie.
          const pares = aNotas(r.mensajes, { estado, etiqueta }).map((n, i) => ({ n, m: r.mensajes[i] })).filter(({ m }) => !excluidos.has(m.autor));
          const nuevas = [];
          let completadas = 0; // ya estaban como texto y ahora reciben su foto
          let fallidos = 0;
          let omitidas = 0;
          let lote = { notas: [], archivos: [] };
          const vaciar = async () => {
            if (lote.notas.length) await esperando(() => almacen.guardar(lote.notas, lote.archivos));
            lote = { notas: [], archivos: [] };
          };
          try {
            for (const [i, { n, m }] of pares.entries()) {
              const previa = almacen.obtener(n.id);
              if (previa && (!m.archivo || previa.adjuntos.length)) continue;
              const nota = previa ? { ...previa, modificada: Date.now() } : n;
              if (m.archivo) {
                try {
                  const listo = await preparar(new File([await medios.get(m.archivo)()], m.archivo), { comprimida: true });
                  nota.adjuntos = [listo.ficha];
                  lote.archivos.push(listo.registro);
                } catch (error) {
                  console.warn(m.archivo, error);
                  fallidos += 1;
                  if (previa || !nota.texto) { omitidas += 1; continue; }
                }
              }
              lote.notas.push(nota);
              if (previa) completadas += 1; else nuevas.push(nota);
              // Se guarda por lotes: si algo interrumpe, lo ya importado queda y se puede seguir.
              if (lote.archivos.length >= 10 || lote.notas.length >= 500) {
                boton.textContent = `Importando ${i + 1} de ${pares.length}`;
                await vaciar();
              }
            }
          } finally { await vaciar(); pantalla?.release().catch(() => {}); }
          if (!abierta) { confirmar(`Importación lista: ${nuevas.length} notas nuevas`, null, { ms: 9000 }); return; }
          resultado(nuevas, pares.length - nuevas.length - completadas - omitidas, completadas, fallidos);
        }),
      }, `Importar ${elegidos.length}`)));
  }

  function resultado(nuevas, repetidas, completadas = 0, fallidos = 0) {
    const sinEtiqueta = nuevas.filter((n) => !n.etiquetas.length).length;
    raiz.replaceChildren(
      h('h1', {}, nuevas.length ? `${nuevas.length} ${nuevas.length === 1 ? 'nota importada' : 'notas importadas'}` : 'No había nada nuevo'),
      completadas ? h('p', {}, `${completadas} que ya tenías recibieron su foto o audio.`) : '',
      fallidos ? h('p', {}, `${fallidos} fotos o audios no se pudieron leer.`) : '',
      repetidas > 0 ? h('p', {}, `${repetidas} ya estaban en tu cuaderno y no se duplicaron.`) : '',
      sinEtiqueta ? h('p', {}, `${sinEtiqueta} no tienen etiqueta. Puedes ponérselas una por una en ratos libres; igual ya aparecen en la búsqueda.`) : '',
      h('div', { class: 'acciones' }, h('a', { class: 'boton principal', href: '#/notas' }, 'Ver mis notas'),
        sinEtiqueta ? h('a', { class: 'boton', href: '#/ordenar' }, 'Ordenar') : '',
        nuevas.length ? h('button', { type: 'button', class: 'boton texto peligro', onclick: intentar(async () => {
          await almacen.eliminar(nuevas.map((n) => n.id));
          confirmar('Importación deshecha');
          vistaImportar(raiz);
        }) }, 'Deshacer importación') : ''));
    scrollTo(0, 0);
  }

  raiz.replaceChildren(
    h('h1', {}, 'Importar de WhatsApp'),
    h('p', {}, 'En WhatsApp abre el chat contigo, toca los tres puntos, Más, Exportar chat. Elige Incluir archivos para traer también fotos y audios, o Sin archivos para solo el texto. Con Cuaderno instalado, elígelo en la lista de apps; si no, guarda el archivo y búscalo aquí.'),
    h('label', { class: 'campo-con-titulo' }, h('span', {}, 'Archivo .txt o .zip'), archivo),
    h('label', { class: 'campo-con-titulo' }, h('span', {}, 'O pega el texto'), pegar), previa);
  if (recibido) { const f = recibido; recibido = null; abrir(f); }
  return { cerrar: () => { abierta = false; clearTimeout(reloj); } };
}
