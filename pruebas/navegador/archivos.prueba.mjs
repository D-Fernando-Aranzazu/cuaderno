// Prueba en Chrome real: fotos, notas de voz, pendientes y carpeta de copias.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crearZip, leerZip } from '../../js/zip.js';
import { AVISO, EN_DISCO as base, LISTA, RAIZ, VISIBLE as visible, boton, esperar, parte } from './arnes.mjs';

await parte('archivos', 8737, async ({ c, v, paso }) => {
  const { js, hasta, ir, escribir, foto, archivo, cdp, pantalla } = v;
  const { descargado, perfil, url: URL_APP } = c;
  /** Toque de dedo en un botón por su texto. */
  const pulsar = async (texto, donde) => { await hasta(`!!${boton(texto, donde)}`, `botón ${texto}`); await v.tocar(boton(texto, donde)); };

  // Dibuja una foto de prueba y la entrega como lo haría «pegar» en Chrome.
  const pegarFoto = (donde = 'document') => js(`(async () => {
    const l = document.createElement('canvas'); l.width = 3000; l.height = 2000; const p = l.getContext('2d');
    const g = p.createLinearGradient(0, 0, 3000, 2000); g.addColorStop(0, '#f6a94a'); g.addColorStop(1, '#27506b'); p.fillStyle = g; p.fillRect(0, 0, 3000, 2000);
    p.fillStyle = '#12242a'; p.beginPath(); p.moveTo(0, 2000); p.lineTo(1100, 900); p.lineTo(1900, 1500); p.lineTo(3000, 700); p.lineTo(3000, 2000); p.fill();
    const d = new DataTransfer(); d.items.add(new File([await new Promise(r => l.toBlob(r, 'image/png'))], 'image.png', { type: 'image/png' }));
    ${donde}.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); })()`);
  await paso('pegar una foto la reduce y la deja en el borrador', async () => {
    await pegarFoto('campo');
    await hasta("document.querySelector('#adjuntos-borrador img')?.naturalWidth === 480");
    const f = await js("import('./js/almacen.js').then(a => a.adjuntosBorrador()[0])");
    assert.deepEqual([f.ancho, f.alto, f.mime], [2400, 1600, 'image/webp']);
  });
  await paso('la foto del borrador sobrevive al cierre y se guarda sin texto', async () => {
    await cdp('Page.reload');
    await hasta("document.querySelector('#adjuntos-borrador img')?.naturalWidth === 480");
    await foto('20-foto-borrador');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 1 && x[0].adjuntos.length === 1 && x[0].texto === '')`);
    assert.equal(await js("document.querySelectorAll('#adjuntos-borrador img').length"), 0);
  });
  await paso('Deshacer devuelve también la foto, y un borrador con texto y foto sobrevive entero', async () => {
    await pulsar('Deshacer', '#mensaje');
    await hasta("document.querySelector('#adjuntos-borrador img')?.naturalWidth === 480");
    await js('campo.focus()');
    await escribir('La luz de esta tarde #reflexion');
    for (let i = 0; i < 2; i++) {
      await cdp('Page.reload');
      await esperar(300);
      await hasta("campo.value === 'La luz de esta tarde #reflexion' && document.querySelector('#adjuntos-borrador img')?.naturalWidth === 480", 'texto y foto tras cerrar');
    }
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 1 && x[0].texto.startsWith('La luz') && x[0].adjuntos.length === 1)`);
  });
  await paso('guardar mientras se graba incluye la nota de voz, y suena', async () => {
    await js("document.getElementById('voz').click()");
    await hasta("!document.getElementById('grabando').hidden");
    await foto('21-grabando');
    await esperar(1800);
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.some(n => n.adjuntos[0]?.tipo === 'audio' && n.adjuntos[0].duracion > 1))`);
    await ir('#/notas?tipo=audio');
    await hasta("document.querySelector('.nota audio')?.src.startsWith('blob:')");
    await js("document.querySelector('.nota .sonar').click()");
    await hasta("Number.isFinite(document.querySelector('.nota audio').duration) && document.querySelector('.nota audio').currentTime > 0", 'audio en marcha');
    await js("document.querySelector('.nota .ritmo').click()");
    assert.equal(await js("document.querySelector('.nota audio').playbackRate"), 1.5);
    await hasta("document.querySelector('.nota audio').paused && Number(document.querySelector('.nota .voz input').value) === 0", 'al terminar vuelve al comienzo');
    await js("document.querySelector('.nota .sonar').click()");
    await hasta("document.querySelector('.nota audio').currentTime > 0.2", 'se puede volver a escuchar');
    await js("document.querySelector('.nota .sonar').click()");
    assert.equal(await js("document.querySelector('.nota audio').paused"), true);
  });
  await paso('lista de pendientes: se arma, continúa con Intro y se marca con un toque', async () => {
    await ir('#/');
    await pulsar('Lista', '#sugerencias');
    await escribir('Comprar pan');
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await escribir('Llamar al banco #compras');
    assert.equal(await js('campo.value'), '- [ ] Comprar pan\n- [ ] Llamar al banco #compras');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 3)`);
    await ir('#/notas?tipo=pendiente');
    await js("document.querySelector('.nota .tarea input').click()");
    await hasta(`(${base}).then(x => x.some(n => n.texto.startsWith('- [x] Comprar pan\\n- [ ]')))`);
  });
  await paso('fijar, añadir y quitar fotos en una nota abierta', async () => {
    const id = await js(`(${base}).then(x => x.find(n => n.texto.startsWith('La luz')).id)`);
    await ir(`#/nota/${id}`);
    await pulsar('Fijar', '#vista');
    await pegarFoto();
    await hasta(`(${base}).then(x => x.some(n => n.fijada && n.adjuntos.length === 2))`);
    await hasta("document.querySelectorAll('#vista .foto img').length === 2");
    await js("document.querySelectorAll('#vista .abrir-foto')[1].click()");
    await hasta("document.querySelector('.visor .acciones').innerText.includes('2 de 2') && document.querySelectorAll('.visor img').length === 2");
    await js("document.querySelector('.carrete').scrollTo({ left: 0, behavior: 'instant' })");
    await hasta("document.querySelector('.visor .acciones').innerText.includes('1 de 2')", 'deslizar pasa a la otra foto');
    await js("document.querySelector('dialog.visor').close()");
    await js("document.querySelector('#vista .quitar').click()");
    await hasta(`(${base}).then(x => x.some(n => n.adjuntos.length === 1 && n.fijada))`);
    await foto('22-nota-foto');
    await js("document.querySelector('.abrir-foto').click()");
    await hasta("document.querySelector('dialog.visor img')?.naturalWidth === 2400");
    await foto('23-visor');
    await js("document.querySelector('dialog.visor').close()");
    await ir('#/notas'); await foto('24-notas');
    await ir('#/notas?tipo=foto');
    assert.equal(await js("document.querySelectorAll('.galeria img').length"), 1);
  });
  await paso('importar un chat con sus fotos completa las notas que ya estaban', async () => {
    const jpg = Buffer.from((await js(`(async () => { const l = document.createElement('canvas'); l.width = 60; l.height = 40; l.getContext('2d').fillRect(0, 0, 60, 40); return l.toDataURL('image/jpeg').split(',')[1]; })()`)), 'base64');
    const ruta = join(perfil, 'chat.txt');
    writeFileSync(ruta, '13/11/2025, 8:00 - Yo: <Multimedia omitido>\nEl boceto de la mesa #mesa');
    const zip = join(perfil, 'chat.zip');
    writeFileSync(zip, Buffer.from(await (await crearZip([
      { nombre: 'Chat de WhatsApp.txt', contenido: '13/11/2025, 8:00 - Yo: IMG-1.jpg (archivo adjunto)\nEl boceto de la mesa #mesa\n14/11/2025, 8:00 - Yo: IMG-2.jpg (archivo adjunto)\n14/11/2025, 8:01 - Yo: IMG-3.jpg (archivo adjunto)' },
      { nombre: 'IMG-1.jpg', contenido: new Blob([jpg]) }, { nombre: 'IMG-2.jpg', contenido: new Blob([jpg]) }, { nombre: 'IMG-3.jpg', contenido: 'dañada' }])).arrayBuffer()));
    await ir('#/importar'); await archivo('#vista input[type=file]', ruta); await pulsar('Importar 1');
    await hasta(`${visible}.includes('1 nota importada')`);
    await ir('#/mas'); await ir('#/importar'); await archivo('#vista input[type=file]', zip); await pulsar('Importar 3');
    await hasta(`${visible}.includes('recibieron su foto')`);
    assert.match(await js(visible), /1 nota importada[\s\S]*1 fotos o audios no se pudieron leer/);
    assert.equal(await js(`(${base}).then(x => x.length)`), 5);
  });
  await paso('la copia completa lleva y devuelve fotos y audios', async () => {
    await ir('#/exportar');
    await pulsar('Guardar copia completa');
    const copia = await descargado(/^cuaderno-[\d-]+\.zip$/);
    await js(`(${base}).then(async x => (await import('./js/almacen.js')).eliminar(x.map(n => n.id)))`);
    const cuantos = "import('./js/almacen.js').then(a => a.idsArchivos()).then(x => x.length)";
    assert.ok(await js(cuantos) <= 1); // queda, a lo sumo, la foto quitada hace un momento
    await archivo('#vista input[type=file]', copia);
    await hasta(`(${base}).then(x => x.length === 5)`);
    assert.ok(await js(cuantos) >= 4);
    await ir('#/notas?tipo=foto');
    await hasta("[...document.querySelectorAll('.galeria img')].filter(i => i.naturalWidth > 0).length === 3");
    await foto('25-galeria');
    await ir('#/exportar');
    await pulsar('Markdown por etiqueta');
    const md = await leerZip(new Uint8Array(readFileSync(await descargado(/etiquetas.*\.zip$/))));
    const nombre = /!\[\[(.+?)\]\]/.exec(md.find((a) => a.nombre === 'Cuaderno/reflexion.md').contenido)[1];
    assert.ok(md.some((a) => a.nombre === `Cuaderno/adjuntos/${nombre}`));
  });
  await paso('una foto dañada no se pierde en silencio ni frena a las demás', async () => {
    await ir('#/');
    const antes = await js(`(${base}).then(x => x.length)`);
    await js(`(async () => { const l = document.createElement('canvas'); l.width = l.height = 40; l.getContext('2d').fillRect(0, 0, 40, 40);
      const e = await import('./js/vistas/escribir.js'); campo.value = 'Con dos fotos';
      e.adjuntar([new File(['nada'], 'rota.jpg', { type: 'image/jpeg' }), new File([await new Promise(r => l.toBlob(r))], 'b.png', { type: 'image/png' })]);
      document.getElementById('guardar').click(); })()`);
    await hasta("document.getElementById('mensaje').innerText.includes('1 de 2 archivos no se añadieron')");
    assert.equal(await js(`(${base}).then(x => x.length)`), antes);
    assert.equal(await js('campo.value'), 'Con dos fotos');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.some(n => n.texto === 'Con dos fotos' && n.adjuntos.length === 1))`);
  });
  await paso('cambiar de pantalla termina la grabación y la conserva', async () => {
    await js("document.getElementById('voz').click()");
    await hasta("!document.getElementById('grabando').hidden");
    await esperar(1200);
    await ir('#/notas');
    await hasta("import('./js/almacen.js').then(a => a.adjuntosBorrador().some(x => x.tipo === 'audio'))");
    await ir('#/');
    await js("document.querySelector('#adjuntos-borrador .quitar').click()");
  });
  await paso('salir de Importar a mitad no pisa la otra pantalla', async () => {
    await ir('#/importar');
    await archivo('#vista input[type=file]', join(RAIZ, 'pruebas/ejemplos/android-dia-mes.txt'));
    await hasta(`!!${boton('Importar 3')}`);
    await js(`${boton('Importar 3')}.click(); location.hash = '#/mas'`);
    await hasta("document.getElementById('mensaje').innerText.includes('Importación lista: 3')");
    assert.match(await js(visible), /^Más/);
  });
  // El selector y el permiso son del sistema: se sustituyen, pero se escribe en un directorio real del navegador.
  const enCarpeta = (d, n) => `(async () => { try { const c = await (await navigator.storage.getDirectory()).getDirectoryHandle('${d}'); return await (await (await c.getFileHandle('${n}')).getFile()).text(); } catch { return ''; } })()`;
  const selector = (d) => js(`window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('${d}', { create: true })`);
  const listar = (d) => js(`(async () => { const s = []; const c = await (await navigator.storage.getDirectory()).getDirectoryHandle('${d}'); for await (const n of c.keys()) s.push(n); return s.sort(); })()`);
  const poner = (d, n, t) => js(`(async () => { const c = await (await navigator.storage.getDirectory()).getDirectoryHandle('${d}', { create: true }); const w = await (await c.getFileHandle('${n}', { create: true })).createWritable(); await w.write(${JSON.stringify(t)}); await w.close(); })()`);
  await paso('la carpeta elegida recibe el JSON y las fotos, y se actualiza sola', async () => {
    await ir('#/exportar'); await foto('26-carpeta-sin-elegir');
    const antes = await js(base);
    await poner('copias', 'ajeno.txt', 'no tocar');
    await selector('copias');
    await pulsar('Elegir carpeta');
    await hasta("document.getElementById('mensaje').innerText.includes('Copia guardada')");
    const copia = JSON.parse(await js(enCarpeta('copias', 'cuaderno-copia.json')));
    assert.equal(copia.app, 'cuaderno');
    assert.deepEqual(copia.notas.map(({ fecha, ...n }) => n), await js("import('./js/almacen.js').then(a => a.todas())"));
    assert.match(copia.notas[0].fecha, /^\d{4}-\d\d-\d\d \d\d:\d\d$/);
    const fotos = new Set(copia.notas.flatMap(n => n.adjuntos.map(a => a.id)));
    assert.ok(fotos.size > 0);
    assert.equal((await listar('copias')).join(), 'ajeno.txt,cuaderno-archivos,cuaderno-copia.json');
    assert.equal(await js("(async () => { let t = 0; const c = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('copias')).getDirectoryHandle('cuaderno-archivos'); for await (const h of c.values()) if ((await h.getFile()).size) t++; return t; })()"), fotos.size);
    assert.deepEqual(await js(base), antes, 'copiar no cambia las notas');
    await foto('27-carpeta-activa');
    await ir('#/');
    await escribir('Va sola a la carpeta #gym');
    await js("document.getElementById('guardar').click()");
    await hasta(`${enCarpeta('copias', 'cuaderno-copia.json')}.then(t => t.includes('Va sola a la carpeta'))`, 'la copia se hace sola', 12000);
    assert.equal(await js("document.getElementById('aviso-copia').hidden"), true);
  });
  await paso('si Android quita el permiso, un toque la pone al día', async () => {
    const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: "let ok = 'prompt'; FileSystemHandle.prototype.queryPermission = async () => ok; FileSystemHandle.prototype.requestPermission = async () => (ok = 'granted');" });
    await cdp('Page.reload');
    await hasta(LISTA);
    await js("document.getElementById('campo').focus()");
    await escribir('Escrita sin permiso');
    await js("document.getElementById('guardar').click()");
    await hasta(boton('Poner al día') + ' && true');
    await foto('28-carpeta-atrasada');
    assert.ok(!(await js(enCarpeta('copias', 'cuaderno-copia.json'))).includes('Escrita sin permiso'));
    await pulsar('Poner al día');
    await hasta(`${enCarpeta('copias', 'cuaderno-copia.json')}.then(t => t.includes('Escrita sin permiso'))`);
    await hasta("document.getElementById('aviso-copia').hidden");
    await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  });
  await paso('no pisa copias de otro dispositivo ni entra en una bóveda; al soltarla no borra nada', async () => {
    const ajena = JSON.stringify({ app: 'cuaderno', version: 2, dispositivo: 'otro', notas: [] });
    await poner('copias', 'cuaderno-copia.json', ajena);
    await ir('#/exportar');
    await pulsar('Copiar ahora');
    await hasta(`${visible}.includes('otro dispositivo')`);
    assert.equal(await js(enCarpeta('copias', 'cuaderno-copia.json')), ajena);
    await selector('copias');
    await pulsar('Cambiar carpeta');
    await hasta(`${enCarpeta('copias', 'cuaderno-copia.json')}.then(t => t.includes('Escrita sin permiso'))`);
    const anterior = (await listar('copias')).find(x => x.startsWith('cuaderno-copia-anterior-'));
    assert.equal(await js(enCarpeta('copias', anterior)), ajena);
    await js("(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle('boveda', { create: true })).getDirectoryHandle('.obsidian', { create: true }))()");
    await selector('boveda');
    await pulsar('Cambiar carpeta');
    await hasta("document.getElementById('mensaje').innerText.includes('bóveda de Obsidian')");
    assert.deepEqual(await listar('boveda'), ['.obsidian']);
    const antes = await listar('copias');
    await pulsar('Dejar de copiar');
    await hasta(boton('Elegir carpeta') + ' && true');
    assert.deepEqual(await listar('copias'), antes);
  });
  await paso('la carpeta de copias sirve para recuperar una nota con su foto', async () => {
    const id = await js("import('./js/almacen.js').then(async a => { const n = a.todas().find(x => x.adjuntos.some(y => y.tipo === 'imagen') && !a.todas().some(o => o !== x && o.adjuntos.some(y => y.id === x.adjuntos[0].id))); await a.eliminar([n.id]); return [n.id, n.adjuntos[0].id, !!(await a.leerArchivo(n.adjuntos[0].id))]; })");
    assert.equal(id[2], false, 'la foto se eliminó de verdad');
    await js(`(async () => { const c = await (await navigator.storage.getDirectory()).getDirectoryHandle('copias'); const d = new DataTransfer();
      d.items.add(await (await c.getFileHandle('cuaderno-copia.json')).getFile());
      for await (const h of (await c.getDirectoryHandle('cuaderno-archivos')).values()) d.items.add(await h.getFile());
      const i = document.querySelector('#vista input[type=file]'); i.files = d.files; i.dispatchEvent(new Event('change')); })()`);
    await hasta(`import('./js/almacen.js').then(async a => !!a.obtener('${id[0]}') && (await a.leerArchivo('${id[1]}')).blob.size > 0)`);
  });
  await paso('compartir una foto desde la galería la deja en el borrador', async () => {
    await ir('#/');
    await hasta('!!navigator.serviceWorker.controller');
    await cdp('Page.setBypassCSP', { enabled: true });
    await cdp('Page.reload');
    await hasta(LISTA);
    await js(`(async () => { const l = document.createElement('canvas'); l.width = l.height = 50; l.getContext('2d').fillRect(0, 0, 50, 50);
      const d = new DataTransfer(); d.items.add(new File([await new Promise(r => l.toBlob(r, 'image/jpeg'))], 'año 1.jpg', { type: 'image/jpeg' }));
      const f = document.createElement('form'); f.method = 'post'; f.enctype = 'multipart/form-data'; f.action = 'compartir';
      const i = document.createElement('input'); i.type = 'file'; i.name = 'archivos'; i.files = d.files; f.append(i); document.body.append(f); f.submit(); })()`);
    await hasta("document.querySelector('#adjuntos-borrador img')?.naturalWidth === 50");
    await cdp('Page.setBypassCSP', { enabled: false });
  });
  await paso('sin errores en la consola', async () => assert.deepEqual(v.errores, []));
});
