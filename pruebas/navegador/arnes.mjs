// Lo común a las pruebas en Chrome real: servidor, perfil temporal, varias ventanas,
// toques de dedo, disco lento y versiones anteriores. Sin librerías: habla con Chrome
// por su protocolo de depuración. No toca tus notas ni tu Chrome.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
export const esperar = (ms) => new Promise((r) => { setTimeout(r, ms); });

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((r) => r && existsSync(r));

/** Celular de referencia: el tamaño de un Moto G34 en Chrome. */
export const CELULAR = { width: 412, height: 915, deviceScaleFactor: 2, mobile: true };

/** Saca del historial una versión publicada: sirve para probar cómo se actualiza de verdad. */
export function versionAnterior(marca, destino) {
  mkdirSync(destino, { recursive: true });
  execFileSync('tar', ['-xf', '-'], { cwd: destino, input: execFileSync('git', ['archive', marca], { cwd: RAIZ, maxBuffer: 1e8 }) });
  return destino;
}

export async function abrirChrome({ puerto, sitio = RAIZ }) {
  if (!CHROME) throw new Error('No encuentro Chrome. Indica la ruta en la variable CHROME.');
  const url = `http://localhost:${puerto}/`;
  const perfil = mkdtempSync(join(tmpdir(), 'cuaderno-'));
  const descargas = join(perfil, 'descargas');
  mkdirSync(descargas);
  mkdirSync(join(RAIZ, 'capturas'), { recursive: true });

  let servidor = null;
  const servir = async (carpeta = sitio) => {
    servidor = spawn(process.execPath, [join(carpeta, 'herramientas/servidor.mjs')], { env: { ...process.env, PUERTO: puerto } });
    await new Promise((r) => { servidor.stdout.once('data', r); });
  };
  const apagar = async () => { servidor.kill(); await esperar(150); };
  await servir();

  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}/perfil`, '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update',
    '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required',
    ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), 'about:blank']);
  const extremo = await new Promise((r) => {
    let s = '';
    chrome.stderr.on('data', (d) => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) r(m[0]); });
  });
  const ws = new WebSocket(extremo);
  await new Promise((r) => { ws.onopen = r; });
  let n = 0;
  const pendientes = new Map();
  const oyentes = new Map(); // sesión -> función
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const p = pendientes.get(m.id); pendientes.delete(m.id); if (m.error) p?.no(new Error(m.error.message)); else p?.si(m.result); }
    else oyentes.get(m.sessionId)?.(m);
  };
  const enviar = (method, params = {}, sessionId = undefined) => new Promise((si, no) => {
    const id = ++n; pendientes.set(id, { si, no }); ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  await enviar('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: descargas });

  /** Una ventana de la app. Todas comparten el mismo almacenamiento, como la app instalada y una pestaña. */
  async function ventana({ pantalla = CELULAR, lentitud = 1, antes = '' } = {}) {
    const { targetId } = await enviar('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await enviar('Target.attachToTarget', { targetId, flatten: true });
    const cdp = (method, params) => enviar(method, params, sessionId);
    const errores = [];
    const consola = [];
    oyentes.set(sessionId, (m) => {
      if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errores.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
      if (m.method === 'Runtime.consoleAPICalled') consola.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    });
    for (const d of ['Page', 'Runtime', 'Log', 'DOM', 'Network']) await cdp(`${d}.enable`);
    await cdp('Emulation.setDeviceMetricsOverride', pantalla);
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: pantalla.mobile, maxTouchPoints: 5 });
    if (lentitud > 1) await cdp('Emulation.setCPUThrottlingRate', { rate: lentitud });
    if (antes) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: antes });

    const js = async (expresion) => {
      const r = await cdp('Runtime.evaluate', { expression: expresion, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const hasta = async (expresion, que = expresion, ms = 5000) => {
      const fin = Date.now() + ms;
      while (Date.now() < fin) { try { const v = await js(expresion); if (v) return v; } catch { /* aún navegando */ } await esperar(25); }
      throw new Error(`No ocurrió en ${ms} ms: ${que}`);
    };
    const v = {
      cdp, js, hasta, errores, consola, targetId,
      async abrir(hash = '', listo = 'document.body.dataset.listo') {
        await cdp('Page.navigate', { url: url + hash });
        if (listo) await hasta(listo, 'la app abre', 15000);
      },
      ir: async (hash) => { await js(`location.hash = '${hash}'`); await esperar(120); },
      escribir: (text) => cdp('Input.insertText', { text }),
      /** Centro visible de un elemento, comprobando que nada lo tape: un dedo no atraviesa avisos. */
      async punto(selector) {
        // Dos cuadros de espera: un dedo tampoco toca lo que todavía se está acomodando.
        await js('Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise(r => setTimeout(r, 150))]).then(() => 1)');
        const p = await js(`(() => { const e = typeof ${selector} === 'string' ? document.querySelector(${selector}) : ${selector}; if (!e) return null;
          let r = e.getBoundingClientRect();
          if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) { e.scrollIntoView({ block: r.top < 0 || r.bottom > innerHeight ? 'center' : 'nearest', inline: 'center', behavior: 'instant' }); r = e.getBoundingClientRect(); }
          const centro = () => [r.left + r.width / 2, r.top + Math.min(r.height / 2, 200)];
          const barra = document.querySelector('#navegacion, .barra-acciones:not([hidden])')?.contains(document.elementFromPoint(...centro()));
          if (barra && !e.closest('#navegacion, .barra-acciones')) { e.scrollIntoView({ block: 'center', behavior: 'instant' }); r = e.getBoundingClientRect(); } // un poco más abajo, como haría cualquiera
          const [x, y] = centro(); const encima = document.elementFromPoint(x, y);
          return { x, y, libre: !!encima && (e.contains(encima) || encima.contains(e)), encima: encima?.outerHTML.slice(0, 120) }; })()`);
        if (!p) throw new Error(`No existe ${selector}`);
        if (!p.libre) throw new Error(`${selector} está tapado por ${p.encima}`);
        return p;
      },
      /** Toque de dedo real (touchstart, touchend y el clic que Chrome deduce). */
      async tocar(selector) {
        const { x, y } = await v.punto(selector);
        await v.tocarEn(x, y);
      },
      async tocarEn(x, y) {
        await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      },
      async mantener(selector, ms = 700) {
        const { x, y } = await v.punto(selector);
        await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await esperar(ms);
        await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      },
      async deslizar(dy, { desde = 700, x = 200, pasos = 10 } = {}) {
        await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: desde }] });
        for (let i = 1; i <= pasos; i++) { await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: desde - (dy * i) / pasos }] }); await esperar(16); }
        await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      },
      /** El botón atrás de Android es un paso atrás en el historial. */
      async atras() {
        const { currentIndex, entries } = await cdp('Page.getNavigationHistory');
        if (!currentIndex) throw new Error('No hay a dónde volver: Android cerraría la app');
        await cdp('Page.navigateToHistoryEntry', { entryId: entries[currentIndex - 1].id });
        await esperar(120);
      },
      alFrente: () => cdp('Page.bringToFront'),
      congelar: (si) => cdp('Page.setWebLifecycleState', { state: si ? 'frozen' : 'active' }),
      sinRed: (si) => cdp('Network.emulateNetworkConditions', { offline: si, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }),
      pantalla: (width, height, mobile = true) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }),
      async foto(nombre) { await esperar(250); const { data } = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(RAIZ, 'capturas', `${nombre}.png`), Buffer.from(data, 'base64')); },
      async archivo(selector, ...rutas) {
        const { result } = await cdp('Runtime.evaluate', { expression: `document.querySelector('${selector}')` });
        await cdp('DOM.setFileInputFiles', { files: rutas, objectId: result.objectId });
      },
      cerrar: () => enviar('Target.closeTarget', { targetId }),
    };
    return v;
  }

  return {
    url, perfil, descargas, ventana, servir, apagar, enviar,
    async descargado(patron) {
      for (let i = 0; i < 80; i++) { const f = readdirSync(descargas).find((x) => patron.test(x)); if (f) { await esperar(150); return join(descargas, f); } await esperar(60); }
      throw new Error(`No se descargó ${patron}`);
    },
    async terminar() {
      await Promise.race([enviar('Browser.close').catch(() => {}), esperar(2000)]);
      servidor?.kill();
      await esperar(300);
      chrome.kill();
      try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* lo limpia el sistema */ }
    },
  };
}

/** Botón o enlace visible que empieza por ese texto. */
export const boton = (texto, donde = 'body') => `[...document.querySelectorAll('${donde} button, ${donde} a')].find(b => b.textContent.trim().startsWith(${JSON.stringify(texto)}) && b.checkVisibility())`;

/** Lo que hay de verdad en el disco, leído con una conexión propia y sin pasar por la app. */
export const EN_DISCO = "new Promise((r,e)=>{const p=indexedDB.open('cuaderno');p.onerror=e;p.onsuccess=()=>{const q=p.result.transaction('notas').objectStore('notas').getAll();q.onsuccess=()=>{p.result.close();r(q.result)}}})";

/** Escribe notas inventadas directamente en el disco, con la forma que dejaba la 2.3. */
export const sembrar = (notas) => `new Promise((r, e) => { const p = indexedDB.open('cuaderno', 2);
  p.onupgradeneeded = () => { for (const t of ['notas', 'archivos']) if (!p.result.objectStoreNames.contains(t)) p.result.createObjectStore(t, { keyPath: 'id' }); };
  p.onerror = e; p.onsuccess = () => { const t = p.result.transaction('notas', 'readwrite'); const lista = ${JSON.stringify(notas)};
    lista.forEach(n => t.objectStore('notas').put(n)); t.oncomplete = () => { p.result.close(); r(lista.length); }; t.onabort = e; } })`;

export const VISIBLE = "document.querySelector('#contenido > .vista:not([hidden])').innerText";
export const LISTA = 'document.body.dataset.listo';
export const AVISO = "document.getElementById('mensaje').innerText";

/**
 * Corre una parte de la batería: abre Chrome y una ventana, cuenta los pasos y deja una captura
 * si algo falla. Termina el proceso con 1 si hubo una falla. SOLO=texto corre solo los pasos que lo digan.
 */
export async function parte(nombre, puerto, f, { sitio, ventana = {}, abrir = true } = {}) {
  const c = await abrirChrome({ puerto, sitio });
  let codigo = 0;
  let hechas = 0;
  let v;
  try {
    v = await c.ventana(ventana);
    if (abrir) await v.abrir();
    const paso = async (que, g) => {
      if (process.env.SOLO && !que.includes(process.env.SOLO)) return;
      const inicio = Date.now();
      try { await g(); } catch (e) { await v.foto(`error-${nombre}`).catch(() => {}); throw new Error(`✖ ${que}\n${e.stack}`); }
      hechas += 1;
      console.log(`✔ [${nombre}] ${que} (${((Date.now() - inicio) / 1000).toFixed(1)} s)`);
    };
    await f({ c, v, paso });
    console.log(`${hechas} comprobaciones correctas (${nombre})`);
  } catch (e) {
    codigo = 1;
    console.error(`[${nombre}]`, e.message, v?.errores ?? '');
  } finally {
    await c.terminar();
    process.exit(codigo);
  }
}
