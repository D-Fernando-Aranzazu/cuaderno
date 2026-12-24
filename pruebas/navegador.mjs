// Prueba de punta a punta en Chrome real, sin librerías: npm run test-navegador
// Usa un perfil temporal: no toca tus notas ni tu Chrome.
// Cuatro partes independientes que corren a la vez: «uso» (escribir, importar, ordenar),
// «entorno» (copias, compartir, sin conexión, pantallas), «archivos» (fotos, voz, tareas)
// y «actualizar» (pasar de la versión 1.0 a esta sin perder nada).
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearZip, leerZip } from '../js/zip.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const PARTE = process.argv[2];
if (!PARTE) {
  const salidas = await Promise.all(['uso', 'entorno', 'archivos', 'actualizar'].map((parte) => new Promise((r) => {
    spawn(process.execPath, [fileURLToPath(import.meta.url), parte], { stdio: 'inherit' }).on('close', r);
  })));
  process.exit(salidas.some(Boolean) ? 1 : 0);
}
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((r) => r && existsSync(r));
if (!CHROME) throw new Error('No encuentro Chrome. Indica la ruta en la variable CHROME.');
const PUERTO = 8735 + ['uso', 'entorno', 'archivos', 'actualizar'].indexOf(PARTE);
const URL_APP = `http://localhost:${PUERTO}/`;
const perfil = mkdtempSync(join(tmpdir(), 'cuaderno-'));
const descargas = join(perfil, 'descargas');
mkdirSync(descargas);
mkdirSync(join(RAIZ, 'capturas'), { recursive: true });
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Para «actualizar» se sirve primero la versión 1.0, sacada del historial.
const sitio = PARTE === 'actualizar' ? join(perfil, 'sitio') : RAIZ;
if (PARTE === 'actualizar') {
  mkdirSync(sitio);
  execFileSync('tar', ['-xf', '-'], { cwd: sitio, input: execFileSync('git', ['archive', 'v1.0'], { cwd: RAIZ, maxBuffer: 1e8 }) });
}
const servir = async () => {
  const p = spawn(process.execPath, [join(sitio, 'herramientas/servidor.mjs')], { env: { ...process.env, PUERTO } });
  await new Promise((r) => p.stdout.once('data', r));
  return p;
};
let servidor = await servir();
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}/perfil`, '--no-first-run', '--no-default-browser-check',
  '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', 'about:blank']);
const extremo = await new Promise((r) => {
  let s = '';
  chrome.stderr.on('data', (d) => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) r(m[0]); });
});
const ws = new WebSocket(extremo);
await new Promise((r) => { ws.onopen = r; });
let n = 0;
const pendientes = new Map();
const errores = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { const p = pendientes.get(m.id); pendientes.delete(m.id); if (m.error) p.no(new Error(m.error.message)); else p.si(m.result); }
  if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errores.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
};
let sesion;
const cdp = (method, params = {}) => new Promise((si, no) => { const id = ++n; pendientes.set(id, { si, no }); ws.send(JSON.stringify({ id, method, params, sessionId: sesion })); });
const { targetInfos } = await cdp('Target.getTargets');
sesion = (await cdp('Target.attachToTarget', { targetId: targetInfos.find((t) => t.type === 'page').targetId, flatten: true })).sessionId;
for (const d of ['Page', 'Runtime', 'Log', 'DOM']) await cdp(`${d}.enable`);
await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: descargas });

const js = async (expresion) => {
  const r = await cdp('Runtime.evaluate', { expression: expresion, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const hasta = async (expresion, que = expresion) => {
  for (let i = 0; i < 80; i++) { try { if (await js(expresion)) return; } catch { /* aún navegando */ } await esperar(60); }
  throw new Error(`No ocurrió: ${que}`);
};
const pantalla = (width, height, mobile) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
const foto = async (nombre) => { await esperar(250); const { data } = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(RAIZ, 'capturas', `${nombre}.png`), Buffer.from(data, 'base64')); };
const escribir = (text) => cdp('Input.insertText', { text });
const boton = (texto, donde = 'body') => `[...document.querySelectorAll('${donde} button, ${donde} a')].find(b => b.textContent.trim().startsWith(${JSON.stringify(texto)}) && b.checkVisibility())`;
const tocar = async (texto, donde) => { await hasta(`!!${boton(texto, donde)}`, `botón ${texto}`); await js(`${boton(texto, donde)}.click()`); };
const ir = async (hash) => { await js(`location.hash = '${hash}'`); await esperar(120); };
const visible = "document.querySelector('.vista:not([hidden])').innerText";
const base = "new Promise((r,e)=>{const p=indexedDB.open('cuaderno');p.onerror=e;p.onsuccess=()=>{const q=p.result.transaction('notas').objectStore('notas').getAll();q.onsuccess=()=>{p.result.close();r(q.result)}}})";
const archivo = async (selector, ruta) => {
  const { result } = await cdp('Runtime.evaluate', { expression: `document.querySelector('${selector}')` });
  await cdp('DOM.setFileInputFiles', { files: [ruta], objectId: result.objectId });
};
const descargado = async (patron) => {
  for (let i = 0; i < 80; i++) { const f = readdirSync(descargas).find((x) => patron.test(x)); if (f) { await esperar(150); return join(descargas, f); } await esperar(60); }
  throw new Error(`No se descargó ${patron}`);
};
let hechas = 0;
const paso = async (nombre, f) => {
  try { await f(); hechas += 1; console.log(`✔ ${nombre}`); } catch (e) { await foto(`error-${PARTE}`).catch(() => {}); throw new Error(`✖ ${nombre}\n${e.stack}`); }
};

let codigo = 0;
try {
  await pantalla(412, 915, true);
  await cdp('Page.navigate', { url: URL_APP });
  await hasta("document.querySelectorAll('#sugerencias button').length > 5", 'carga');

  if (PARTE === 'uso') {
  await paso('al abrir, el cursor ya está en el campo', async () => {
    assert.equal(await js('document.activeElement.id'), 'campo');
    await foto('1-escribir-vacio');
  });
  await paso('escribir y guardar con un toque deja la nota en disco y el campo listo', async () => {
    await escribir('Press inclinado 50 lb: 12, 9, 8 #gym');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 1)`);
    assert.equal(await js('campo.value'), '');
    assert.equal(await js('document.activeElement.id'), 'campo');
    assert.equal(await js("document.querySelectorAll('#camino-semana .huella').length"), 1);
  });
  await paso('sugiere etiquetas usadas y las completa', async () => {
    await escribir('Hoy subo peso #gy');
    await hasta(`${boton('#gym', '#sugerencias')} && true`);
    await tocar('#gym', '#sugerencias');
    assert.equal(await js('campo.value'), 'Hoy subo peso #gym ');
  });
  await paso('muestra lo último en esa etiqueta', async () => {
    assert.match(await js("document.getElementById('ultima').innerText"), /Lo último en #gym[\s\S]*50 lb/);
    await foto('2-escribir-gym');
  });
  await paso('el borrador sobrevive al cierre de la app', async () => {
    await cdp('Page.reload');
    await hasta("window.campo?.value === 'Hoy subo peso #gym '", 'borrador recuperado');
    await hasta("document.querySelectorAll('#sugerencias button').length > 5");
  });
  await paso('Deshacer devuelve el texto al campo', async () => {
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 2)`);
    await tocar('Deshacer', '#mensaje');
    await hasta("campo.value === 'Hoy subo peso #gym'");
    assert.equal(await js(`(${base}).then(x => x.length)`), 1);
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 2)`);
  });
  await paso('el texto de una nota nunca se ejecuta como HTML', async () => {
    await escribir('<img src=x onerror="window.mal=1"> <b>no</b> #mesa');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 3)`);
    await ir('#/notas');
    assert.equal(await js("document.querySelectorAll('.nota img, .nota b').length"), 0);
    assert.equal(await js('window.mal'), undefined);
  });
  await paso('Repetir trae lo último de la etiqueta y se puede deshacer', async () => {
    await ir('#/');
    await escribir('#gym');
    await tocar('Repetir', '#ultima');
    assert.equal(await js('campo.value'), 'Hoy subo peso #gym');
    assert.equal(await js("document.querySelector('#ultima .repetir')"), null, 'ya está copiado: no se ofrece otra vez');
    await tocar('Deshacer', '#mensaje');
    assert.equal(await js('campo.value'), '#gym');
    await js("campo.value = ''; campo.dispatchEvent(new Event('input'))");
  });
  await paso('importar pegando: fechas mes/día, vista previa y sin duplicados', async () => {
    const chat = readFileSync(join(RAIZ, 'pruebas/ejemplos/android-mes-dia.txt'), 'utf8');
    await ir('#/importar');
    await js("document.querySelector('#vista textarea').focus()");
    await escribir(chat);
    await hasta(`${boton('Importar 5')} && true`);
    assert.equal(await js("document.querySelector('#vista select').value"), 'mda');
    assert.match(await js(visible), /13 de noviembre de 2025, 21:05/);
    assert.doesNotMatch(await js(visible), /\b(false|null|undefined|NaN)\b/);
    await foto('3-importar');
    await tocar('Importar 5');
    await hasta(`${visible}.includes('5 notas importadas')`);
    await ir('#/mas'); await ir('#/importar');
    await archivo('#vista input[type=file]', join(RAIZ, 'pruebas/ejemplos/android-mes-dia.txt'));
    await tocar('Importar 5');
    await hasta(`${visible}.includes('No había nada nuevo')`);
    assert.equal(await js(`(${base}).then(x => x.length)`), 8);
  });
  await paso('búsqueda instantánea por texto (sin tildes) y etiqueta', async () => {
    await ir('#/notas');
    await js("document.getElementById('buscar').focus()");
    await escribir('caminando #refle');
    assert.equal(await js("document.querySelectorAll('.nota').length"), 1);
    assert.equal(await js('document.activeElement.id'), 'buscar');
    assert.deepEqual(await js("[...CSS.highlights.get('busqueda')].map(String)"), ['Caminando']);
    await foto('13-busqueda');
    await ir('#/notas?etiqueta=gym');
    assert.equal(await js("document.querySelectorAll('.nota').length"), 3);
    await foto('4-notas');
  });
  await paso('el círculo cambia el estado y se puede filtrar por él', async () => {
    await js("document.querySelector('.nota .punto').click()");
    await hasta("document.querySelector('.nota .marca.retomar') && true");
    await ir('#/notas?estado=retomar');
    assert.equal(await js("document.querySelectorAll('.nota').length"), 1);
  });
  await paso('editar guarda solo, y continuar enlaza las dos ideas', async () => {
    await js("document.querySelector('.nota .pie a').click()");
    await hasta("document.querySelector('#vista textarea') && true");
    await js("(t => { t.focus(); t.setSelectionRange(t.value.length, t.value.length); })(document.querySelector('#vista textarea'))");
    await escribir(' y descanso');
    await hasta(`${visible}.includes('Cambios guardados')`);
    await foto('5-nota');
    await tocar('Continuar la idea');
    await hasta("!document.getElementById('continuacion').hidden");
    await escribir('La siguiente vez, menos peso');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.some(n => n.continua))`);
    assert.ok(await js(`(${base}).then(x => x.some(n => n.texto.endsWith('y descanso')))`));
  });
  await paso('ordenar pone etiquetas a las notas sueltas', async () => {
    await ir('#/ordenar');
    await tocar('#gym', '#vista');
    await foto('6-ordenar');
    await tocar('Guardar y seguir');
    await hasta(`(${base}).then(x => x.some(n => n.texto === 'La siguiente vez, menos peso #gym'))`);
  });
  await paso('domingo: conteo, abiertas, grupos y nota vieja', async () => {
    await ir('#/domingo');
    const t = await js(visible);
    assert.match(t, /Dejaste 4 notas\. Lo que más volvió fue #gym/);
    assert.match(t, /Siguen abiertas \(3\)/);
    assert.match(t, /Pensabas esto hace 1 año/);
    await esperar(5000); // que el aviso anterior no tape la captura
    await foto('7-domingo');
    await js('scrollTo(0, 900)');
    await foto('8-domingo-abajo');
  });
  await paso('papelera: mover, recuperar', async () => {
    const id = await js(`(${base}).then(x => x.find(n => n.texto.includes('<img')).id)`);
    await ir(`#/nota/${id}`);
    await tocar('Papelera', '#vista');
    await hasta(`(${base}).then(x => x.some(n => n.borrada))`);
    await ir('#/papelera');
    await tocar('Recuperar', '#vista');
    await hasta(`(${base}).then(x => !x.some(n => n.borrada))`);
  });
  await paso('una nota con día vuelve a Escribir, y se resuelve o se aplaza con un toque', async () => {
    await ir('#/');
    await tocar('Vuelve', '#sugerencias');
    await hasta("!!document.querySelector('dialog[open]')");
    await foto('14-elegir-dia');
    await tocar('Mañana', 'dialog');
    await hasta(`!!${boton('Vuelve mañana', '#sugerencias')}`);
    await escribir('Llamar al banco');
    await cdp('Page.reload'); // el día elegido también es parte del borrador
    await hasta(`campo.value === 'Llamar al banco' && !!${boton('Vuelve mañana', '#sugerencias')}`);
    await js("document.getElementById('guardar').click()");
    await hasta("document.getElementById('mensaje').innerText.includes('Guardada. Vuelve mañana')");
    const [n] = await js(`(${base}).then(x => x.filter(n => n.texto === 'Llamar al banco'))`);
    assert.equal(n.estado, 'retomar');
    assert.equal(await js("document.getElementById('vuelven').hidden"), true, 'todavía no es el día');
    assert.ok(await js(`!!${boton('Vuelve', '#sugerencias')} && !${boton('Vuelve mañana', '#sugerencias')}`), 'el día no se queda pegado');
    // Pasan los días: una vence hoy y otra venció anteayer.
    await js(`(async () => { const a = await import('./js/almacen.js'); const { crearNota } = await import('./js/notas.js'); const { claveDia, sumarDias } = await import('./js/fechas.js');
      await a.cambiar('${n.id}', { vuelve: claveDia(Date.now()) });
      await a.guardar(crearNota('- [ ] Pagar el recibo\\n- [ ] Guardar el comprobante', { vuelve: claveDia(sumarDias(Date.now(), -2)), estado: 'retomar' })); })()`);
    await hasta("document.querySelectorAll('#vuelven li').length === 2");
    assert.match(await js("document.getElementById('vuelven').innerText"), /Vuelven hoy \(2\)[\s\S]*Pagar el recibo[\s\S]*Te espera desde hace 2 días[\s\S]*Llamar al banco/);
    await esperar(4200);
    await foto('15-vuelven');
    await js("document.querySelector('#vuelven .listo').click()");
    await hasta("document.querySelectorAll('#vuelven li').length === 1");
    await tocar('Deshacer', '#mensaje');
    await hasta("document.querySelectorAll('#vuelven li').length === 2");
    await js("document.querySelectorAll('#vuelven .boton-icono')[0].click()");
    await tocar('En una semana', 'dialog');
    await hasta("document.querySelectorAll('#vuelven li').length === 1");
    await ir('#/notas?tipo=vuelve');
    assert.match(await js(visible), /Hoy[\s\S]*Llamar al banco[\s\S]*Pagar el recibo/);
    assert.ok(await js("(b => b.left >= 0 && b.right <= innerWidth)(document.querySelector('[data-filtro=\"c:vuelve\"]').getBoundingClientRect())"), 'el filtro puesto se ve');
    await foto('16-agenda');
    await ir(`#/nota/${n.id}`);
    assert.match(await js(visible), /Vuelve hoy/);
    await tocar('Vuelve', '#vista .herramientas');
    await tocar('Que no vuelva', 'dialog');
    await hasta(`(${base}).then(x => x.find(n => n.texto === 'Llamar al banco').vuelve === null)`);
    await js(`(${base}).then(async x => (await import('./js/almacen.js')).eliminar(x.filter(n => /banco|recibo/.test(n.texto)).map(n => n.id)))`);
  });
  } else if (PARTE === 'entorno') {
  await js(`(async () => { const a = await import('./js/almacen.js'); const { crearNota } = await import('./js/notas.js');
    await a.guardar(Array.from({ length: 9 }, (_, i) => crearNota('Nota de prueba ' + i + (i % 2 ? ' #gym' : ' #mesa'), { creada: Date.now() - i * 3e7 }))); })()`);
  await paso('exportar JSON y Markdown, y restaurar', async () => {
    await ir('#/exportar');
    await tocar('Guardar copia completa');
    const copia = await descargado(/^cuaderno-[\d-]+\.zip$/);
    assert.equal(JSON.parse((await leerZip(new Uint8Array(readFileSync(copia)), (x) => x === 'cuaderno.json'))[0].contenido).notas.length, 9);
    await tocar('Markdown por etiqueta');
    const zip = await leerZip(new Uint8Array(readFileSync(await descargado(/etiquetas.*\.zip$/))));
    assert.ok(zip.some((a) => a.nombre === 'Cuaderno/gym.md'));
    await js(`(${base}).then(async x => (await import('./js/almacen.js')).eliminar(x.map(n => n.id)))`);
    assert.equal(await js(`(${base}).then(x => x.length)`), 0);
    await archivo('#vista input[type=file]', copia);
    await hasta(`(${base}).then(x => x.length === 9)`);
  });
  await paso('compartir desde otra app llega al borrador sin pasar por el servidor', async () => {
    await hasta('!!navigator.serviceWorker.controller', 'service worker activo');
    // Android envía un formulario desde fuera; aquí se levanta la CSP para poder imitarlo.
    await ir('#/');
    await cdp('Page.setBypassCSP', { enabled: true });
    await cdp('Page.reload');
    await hasta("document.querySelectorAll('#sugerencias button').length > 5");
    await js(`(() => { const f = document.createElement('form'); f.method = 'post'; f.enctype = 'multipart/form-data'; f.action = 'compartir';
      const i = document.createElement('input'); i.name = 'text'; i.value = 'Idea compartida'; f.append(i); document.body.append(f); f.submit(); })()`);
    await hasta("window.campo?.value === 'Idea compartida'");
    assert.equal(await js('location.search'), '');
    await cdp('Page.setBypassCSP', { enabled: false });
  });
  await paso('sin servidor ni internet la app abre y guarda', async () => {
    servidor.kill();
    await esperar(200);
    await cdp('Page.navigate', { url: 'about:blank' });
    await cdp('Page.navigate', { url: URL_APP });
    await hasta("document.querySelectorAll('#sugerencias button').length > 5", 'carga sin conexión');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 10)`);
    servidor = await servir();
  });
  await paso('Chrome la considera instalable', async () => {
    const { installabilityErrors } = await cdp('Page.getInstallabilityErrors');
    assert.deepEqual(installabilityErrors.map((e) => e.errorId).filter((e) => e !== 'in-incognito'), []);
    const m = await cdp('Page.getAppManifest');
    assert.deepEqual(m.errors, []);
  });
  await paso('con 5.000 notas la búsqueda responde en menos de 100 ms', async () => {
    const ms = await js(`(async () => {
      const a = await import('./js/almacen.js'); const { crearNota } = await import('./js/notas.js');
      const notas = Array.from({ length: 5000 }, (_, i) => crearNota('Idea número ' + i + ' sobre el camino y la ciudad #tema' + (i % 40), { creada: Date.now() - i * 7e6 }));
      await a.guardar(notas); location.hash = '#/notas'; await new Promise(r => setTimeout(r, 400));
      const b = document.getElementById('buscar'); const t = performance.now(); b.value = 'numero 4321'; b.dispatchEvent(new Event('input')); b.offsetHeight;
      const ms = performance.now() - t; if (document.querySelectorAll('.nota').length !== 1) throw new Error('no encontró');
      await a.eliminar(notas.map(n => n.id)); return ms; })()`);
    console.log(`  ${ms.toFixed(0)} ms`);
    assert.ok(ms < 100);
  });
  await paso('nada se sale del ancho; con el teclado abierto se ve Guardar', async () => {
    const nota = await js(`(${base}).then(x => '#/nota/' + x[0].id)`);
    await js(`(${base}).then(async x => { const { claveDia } = await import('./js/fechas.js'); await (await import('./js/almacen.js')).cambiar(x[0].id, { vuelve: claveDia(Date.now()) }); })`);
    for (const [ancho, alto] of [[320, 640], [412, 915], [1280, 800]]) {
      await pantalla(ancho, alto, ancho < 900);
      for (const r of ['#/', '#/notas', '#/domingo', '#/mas', '#/importar', '#/exportar', '#/ordenar', nota]) {
        await ir(r);
        assert.doesNotMatch(await js(visible), /\b(false|null|undefined|NaN)\b/, r);
        assert.ok(await js('document.documentElement.scrollWidth <= innerWidth'), `${r} a ${ancho}px`);
      }
    }
    // Con el dictado activado hay cinco botones: redondos, y Guardar dentro del margen.
    await ir('#/');
    await js("document.getElementById('microfono').hidden = false");
    for (const ancho of [320, 360, 399, 400, 412]) {
      await pantalla(ancho, 740, true);
      const m = await js(`(() => { const g = document.getElementById('guardar'); const c = campo.getBoundingClientRect();
        return { dentro: g.getBoundingClientRect().right <= c.right + 1, entero: g.scrollWidth <= g.clientWidth,
          redondos: [...document.querySelectorAll('.boton-redondo')].filter(b => !b.hidden).map(b => b.getBoundingClientRect()).every(r => r.width >= 44 && Math.abs(r.width - r.height) <= 1) }; })()`);
      assert.deepEqual(m, { dentro: true, entero: true, redondos: true }, `barra a ${ancho}px`);
    }
    await js("document.getElementById('microfono').hidden = true");
    await pantalla(1280, 800, false);
    await ir('#/'); await foto('9-computador');
    await pantalla(412, 480, true);
    await js('campo.focus()');
    await escribir('Escribo con el teclado abierto #gym');
    await esperar(150);
    assert.ok(await js("document.getElementById('guardar').getBoundingClientRect().bottom <= innerHeight"));
    await foto('10-teclado');
    await pantalla(412, 915, true);
    await js("window.aplicarTema('claro')");
    await ir('#/domingo'); await foto('11-claro');
    await ir('#/mas'); await foto('12-mas');
  });
  } else if (PARTE === 'archivos') {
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
    await tocar('Deshacer', '#mensaje');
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
    await tocar('Lista', '#sugerencias');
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
    await tocar('Fijar', '#vista');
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
    await ir('#/importar'); await archivo('#vista input[type=file]', ruta); await tocar('Importar 1');
    await hasta(`${visible}.includes('1 nota importada')`);
    await ir('#/mas'); await ir('#/importar'); await archivo('#vista input[type=file]', zip); await tocar('Importar 3');
    await hasta(`${visible}.includes('recibieron su foto')`);
    assert.match(await js(visible), /1 nota importada[\s\S]*1 fotos o audios no se pudieron leer/);
    assert.equal(await js(`(${base}).then(x => x.length)`), 5);
  });
  await paso('la copia completa lleva y devuelve fotos y audios', async () => {
    await ir('#/exportar');
    await tocar('Guardar copia completa');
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
    await tocar('Markdown por etiqueta');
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
    await tocar('Elegir carpeta');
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
    await hasta(`${enCarpeta('copias', 'cuaderno-copia.json')}.then(t => t.includes('Va sola a la carpeta'))`);
    assert.equal(await js("document.getElementById('aviso-copia').hidden"), true);
  });
  await paso('si Android quita el permiso, un toque la pone al día', async () => {
    const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: "let ok = 'prompt'; FileSystemHandle.prototype.queryPermission = async () => ok; FileSystemHandle.prototype.requestPermission = async () => (ok = 'granted');" });
    await cdp('Page.reload');
    await hasta("document.querySelectorAll('#sugerencias button').length > 5");
    await js("document.getElementById('campo').focus()");
    await escribir('Escrita sin permiso');
    await js("document.getElementById('guardar').click()");
    await hasta(boton('Poner al día') + ' && true');
    await foto('28-carpeta-atrasada');
    assert.ok(!(await js(enCarpeta('copias', 'cuaderno-copia.json'))).includes('Escrita sin permiso'));
    await tocar('Poner al día');
    await hasta(`${enCarpeta('copias', 'cuaderno-copia.json')}.then(t => t.includes('Escrita sin permiso'))`);
    await hasta("document.getElementById('aviso-copia').hidden");
    await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  });
  await paso('no pisa copias de otro dispositivo ni entra en una bóveda; al soltarla no borra nada', async () => {
    const ajena = JSON.stringify({ app: 'cuaderno', version: 2, dispositivo: 'otro', notas: [] });
    await poner('copias', 'cuaderno-copia.json', ajena);
    await ir('#/exportar');
    await tocar('Copiar ahora');
    await hasta(`${visible}.includes('otro dispositivo')`);
    assert.equal(await js(enCarpeta('copias', 'cuaderno-copia.json')), ajena);
    await selector('copias');
    await tocar('Cambiar carpeta');
    await hasta(`${enCarpeta('copias', 'cuaderno-copia.json')}.then(t => t.includes('Escrita sin permiso'))`);
    const anterior = (await listar('copias')).find(x => x.startsWith('cuaderno-copia-anterior-'));
    assert.equal(await js(enCarpeta('copias', anterior)), ajena);
    await js("(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle('boveda', { create: true })).getDirectoryHandle('.obsidian', { create: true }))()");
    await selector('boveda');
    await tocar('Cambiar carpeta');
    await hasta("document.getElementById('mensaje').innerText.includes('bóveda de Obsidian')");
    assert.deepEqual(await listar('boveda'), ['.obsidian']);
    const antes = await listar('copias');
    await tocar('Dejar de copiar');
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
    await hasta("document.querySelectorAll('#sugerencias button').length > 5");
    await js(`(async () => { const l = document.createElement('canvas'); l.width = l.height = 50; l.getContext('2d').fillRect(0, 0, 50, 50);
      const d = new DataTransfer(); d.items.add(new File([await new Promise(r => l.toBlob(r, 'image/jpeg'))], 'año 1.jpg', { type: 'image/jpeg' }));
      const f = document.createElement('form'); f.method = 'post'; f.enctype = 'multipart/form-data'; f.action = 'compartir';
      const i = document.createElement('input'); i.type = 'file'; i.name = 'archivos'; i.files = d.files; f.append(i); document.body.append(f); f.submit(); })()`);
    await hasta("document.querySelector('#adjuntos-borrador img')?.naturalWidth === 50");
    await cdp('Page.setBypassCSP', { enabled: false });
  });
  } else {
  await paso('actualizar desde la 1.0 conserva notas, borrador y estados', async () => {
    await escribir('Mi primera nota en la versión anterior #gym');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 1)`);
    const antes = await js(base);
    assert.equal(antes[0].adjuntos, undefined);
    await escribir('Borrador a medias');
    await hasta('!!navigator.serviceWorker.controller');
    await hasta("navigator.serviceWorker.getRegistration().then(r => !!r.active && !r.installing)");
    for (const f of ['index.html', 'estilos.css', 'manifest.webmanifest', 'sw.js', 'js', 'iconos']) cpSync(join(RAIZ, f), join(sitio, f), { recursive: true });
    await cdp('Page.reload');
    await hasta(`document.getElementById('mensaje').innerText.includes('Hay una versión nueva')`);
    await tocar('Actualizar', '#mensaje');
    await hasta("!!document.getElementById('voz') && document.querySelectorAll('#sugerencias button').length > 5", 'versión nueva en pantalla');
    assert.deepEqual(await js(base), antes);
    assert.equal(await js('campo.value'), 'Borrador a medias');
    await ir('#/notas');
    assert.match(await js(visible), /Mi primera nota en la versión anterior/);
    await js("document.querySelector('.nota .punto').click()");
    await hasta(`(${base}).then(x => x[0].estado === 'retomar' && x[0].texto === ${JSON.stringify('Mi primera nota en la versión anterior #gym')})`);
  });
  }
  await paso('sin errores en la consola', async () => assert.deepEqual(errores, []));
  console.log(`\n${hechas} comprobaciones correctas (${PARTE}). Imágenes en capturas/`);
} catch (e) {
  codigo = 1;
  console.error(e.message, errores);
} finally {
  await cdp('Browser.close').catch(() => {});
  servidor.kill();
  await esperar(500);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* lo limpia el sistema */ }
  process.exit(codigo);
}
