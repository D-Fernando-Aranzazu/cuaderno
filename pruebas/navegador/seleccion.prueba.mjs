// Elegir varias notas y actuar sobre todas, con el dedo, y salir con el atrás de Android.
import assert from 'node:assert/strict';
import { AVISO, EN_DISCO as base, boton, esperar, parte, sembrar } from './arnes.mjs';
import { inventar } from './inventadas.mjs';

const notas = inventar(300);
const FILA = (n) => `document.querySelectorAll('.lista .nota')[${n}]`;
const ELEGIDAS = "document.querySelector('.barra-elegidas p').textContent";
const ACTIVA = "document.body.classList.contains('eligiendo')";
const elegidas = "[...document.querySelectorAll('.lista .nota[aria-checked=true]')].map(l => l.dataset.id)";

await parte('seleccion', 8744, async ({ c, v, paso }) => {
  const { js, hasta, ir, foto } = v;
  await js(sembrar(notas));
  await v.abrir();
  const disco = () => js(`(${base}).then(x => Object.fromEntries(x.map(n => [n.id, n])))`);
  const accion = (texto) => v.tocar(boton(texto, '.barra-acciones'));
  const abrir = async (hash) => { await ir('#/'); await ir(hash); };

  await paso('mantener presionada una empieza a elegir, sin abrir la nota ni marcar texto', async () => {
    await abrir('#/notas?grupo=reflexion');
    await v.mantener(`${FILA(1)}.querySelector('.cuerpo')`);
    assert.equal(await js(ACTIVA), true);
    assert.equal(await js(ELEGIDAS), '1 seleccionada');
    assert.match(await js('location.hash'), /^#\/notas/);
    assert.equal(await js('getSelection().toString()'), '');
    assert.equal(await js("document.getElementById('navegacion').checkVisibility()"), false);
  });
  await paso('un toque suma o quita, también sobre el círculo o una etiqueta; bajar no elige', async () => {
    await v.tocar(`${FILA(2)}.querySelector('.cuerpo')`);
    await v.tocar(`${FILA(3)}.querySelector('.punto').closest('.nota')`);
    assert.equal(await js(ELEGIDAS), '3 seleccionadas');
    await v.tocar(FILA(2));
    assert.equal(await js(ELEGIDAS), '2 seleccionadas');
    await v.deslizar(300);
    await esperar(400);
    assert.equal(await js(ELEGIDAS), '2 seleccionadas');
    assert.ok(await js('scrollY') > 100);
    await foto('40-elegir');
  });
  await paso('el atrás de Android sale de la selección y sigue en la misma lista', async () => {
    const y = await js('scrollY');
    const antes = await js('location.hash');
    await v.atras();
    assert.equal(await js(ACTIVA), false);
    assert.equal(await js('location.hash'), antes);
    assert.equal(await js('scrollY'), y);
    assert.equal(await js("document.querySelectorAll('.lista [aria-checked]').length"), 0);
    await v.atras();
    assert.equal(await js('location.hash'), '#/', 'el siguiente atrás ya sale de Notas');
  });
  await paso('mantener presionada otra elige también las del medio', async () => {
    await abrir('#/notas');
    await v.mantener(FILA(1));
    await v.mantener(FILA(4));
    assert.equal(await js(ELEGIDAS), '4 seleccionadas');
    assert.deepEqual(await js(elegidas), notas.slice(1, 5).map((n) => n.id));
    await v.tocar("document.querySelector('[aria-label=\"Salir de la selección\"]')");
    await hasta(`!${ACTIVA}`);
  });
  await paso('todas las del filtro, también las que no se han dibujado: resolverlas de una vez y Deshacer', async () => {
    await abrir('#/notas?estado=retomar');
    const suyas = notas.filter((n) => n.estado === 'retomar' && n.etiquetas.includes('reflexion'));
    await v.mantener(FILA(0));
    await v.tocar("document.querySelector('.barra-elegidas .boton.texto')");
    assert.equal(await js(ELEGIDAS), `${suyas.length} seleccionadas`);
    await accion('Estado');
    await foto('41-estado-varias');
    await v.tocar(boton('Resuelta', '.menu-corto'));
    await hasta(`${AVISO}.includes('${suyas.length} reflexiones guardadas como resueltas')`);
    assert.equal(await js(ACTIVA), false, 'al terminar sale de la selección');
    let d = await disco();
    assert.ok(suyas.every((n) => d[n.id].estado === 'resuelta'));
    assert.ok(notas.filter((n) => !suyas.includes(n)).every((n) => JSON.stringify(d[n.id]) === JSON.stringify(n)), 'las demás ni se tocan');
    await v.tocar(boton('Deshacer', '#mensaje'));
    await hasta(`${AVISO}.includes('Deshecho')`);
    d = await disco();
    assert.deepEqual(notas.map((n) => d[n.id]), notas, 'todo vuelve a quedar idéntico');
  });
  await paso('en un grupo mezclado el estado solo toca las reflexiones, y lo dice', async () => {
    await abrir('#/notas?grupo=');
    await v.mantener(FILA(0));
    await v.mantener(FILA(9));
    const diez = notas.slice(0, 10);
    const r = diez.filter((n) => n.etiquetas.includes('reflexion'));
    await accion('Estado');
    await v.tocar(boton('Resuelta', '.menu-corto'));
    await hasta(`/no llevan? estado/.test(${AVISO})`);
    const d = await disco();
    assert.ok(r.every((n) => d[n.id].estado === 'resuelta'));
    assert.ok(diez.filter((n) => !r.includes(n)).every((n) => d[n.id].estado === n.estado));
    await v.tocar(boton('Deshacer', '#mensaje'));
    await hasta(`${AVISO}.includes('Deshecho')`);
  });
  await paso('pasarlas a reflexión y a simple nota conserva el estado de cada una', async () => {
    await abrir('#/notas?grupo=nota');
    const simples = notas.filter((n) => !n.etiquetas.includes('reflexion')).slice(0, 3);
    await v.mantener(FILA(0)); await v.tocar(FILA(1)); await v.tocar(FILA(2));
    assert.equal(await js(`${boton('Estado', '.barra-acciones')}.disabled`), true, 'las simples notas no llevan estado');
    await accion('Reflexión');
    await hasta(`${AVISO}.includes('3 notas guardadas en Reflexiones')`);
    let d = await disco();
    simples.forEach((n) => { assert.deepEqual([d[n.id].texto, d[n.id].estado], [`${n.texto} #reflexion`, n.estado]); assert.ok(d[n.id].etiquetas.includes('reflexion')); });
    await abrir('#/notas?grupo=reflexion');
    const ids = await js(`[...document.querySelectorAll('.lista .nota')].slice(0, 8).map(l => l.dataset.id)`);
    const donde = simples.map((n) => ids.indexOf(n.id)).filter((i) => i >= 0);
    await v.mantener(FILA(donde[0]));
    for (const i of donde.slice(1)) await v.tocar(FILA(i));
    await accion('Nota o dato');
    await hasta(`${AVISO}.includes('en Notas y datos')`);
    d = await disco();
    donde.forEach((i) => { const n = simples.find((x) => x.id === ids[i]); assert.deepEqual([d[n.id].texto, d[n.id].estado], [n.texto, n.estado], 'queda como estaba'); });
  });
  await paso('poner y quitar etiquetas a varias', async () => {
    await abrir('#/notas?etiqueta=gym');
    await v.mantener(FILA(0)); await v.tocar(FILA(1));
    const ids = await js(elegidas);
    await accion('Etiquetas');
    await hasta("!!document.querySelector('dialog[open]')");
    await v.tocar(`document.querySelector('dialog .quitar-etiquetas button')`);
    await v.tocar(`document.querySelector('dialog input')`);
    await v.escribir('fuerza, #Rutina');
    await foto('42-etiquetas');
    await v.tocar(boton('Guardar', 'dialog'));
    await hasta(`${AVISO}.includes('2 notas guardadas con #fuerza #rutina, sin #gym')`);
    const d = await disco();
    ids.forEach((id) => assert.deepEqual(d[id].etiquetas, ['fuerza', 'rutina']));
    await v.tocar(boton('Deshacer', '#mensaje'));
    await hasta(`(${base}).then(x => x.filter(n => n.etiquetas.includes('fuerza')).length === 0)`);
  });
  await paso('varias a la papelera, y Deshacer las trae de vuelta', async () => {
    await abrir('#/notas?grupo=');
    await v.mantener(FILA(0)); await v.tocar(FILA(1)); await v.tocar(FILA(2));
    const ids = await js(elegidas);
    await accion('Papelera');
    await hasta(`${AVISO}.includes('3 notas en la papelera')`);
    assert.equal(await js(`document.querySelectorAll('.lista .nota')[0].dataset.id === '${ids[0]}'`), false);
    await v.tocar(boton('Deshacer', '#mensaje'));
    await hasta(`(${base}).then(x => x.every(n => !n.borrada))`);
  });
  await paso('si el disco no guarda, no se sale: lo elegido sigue elegido y Reintentar lo termina', async () => {
    await abrir('#/notas?grupo=reflexion');
    await v.mantener(FILA(0)); await v.tocar(FILA(1));
    await js(`(() => { const o = IDBObjectStore.prototype.put; window.roto = true; IDBObjectStore.prototype.put = function (...a) { if (window.roto) throw new DOMException('falla de prueba', 'DataError'); return o.apply(this, a); }; })()`);
    await accion('Estado');
    await v.tocar(boton('Resuelta', '.menu-corto'));
    await hasta(`${AVISO}.includes('No se guardó')`);
    assert.equal(await js(ELEGIDAS), '2 seleccionadas');
    const ids = await js(elegidas);
    await js('window.roto = false');
    await v.tocar(boton('Reintentar', '#mensaje'));
    await hasta(`${AVISO}.includes('2 reflexiones guardadas como resueltas')`);
    const d = await disco();
    assert.ok(ids.every((id) => d[id].estado === 'resuelta'));
    v.errores.length = 0;
  });
  await paso('sin dedo también se puede: botón Seleccionar, barra espaciadora y Escape', async () => {
    await abrir('#/notas');
    await v.tocar(boton('Seleccionar', '.encabezado-lista'));
    await hasta(ACTIVA);
    await js(`${FILA(0)}.focus()`);
    await v.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' });
    assert.equal(await js(ELEGIDAS), '1 seleccionada');
    await v.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await hasta(`!${ACTIVA}`);
  });
  await paso('sin errores en la consola', async () => assert.deepEqual(v.errores, []));
});
