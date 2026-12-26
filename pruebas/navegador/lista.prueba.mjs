// La lista de Notas con muchas notas: no se traba, no salta y al volver está donde se dejó.
import assert from 'node:assert/strict';
import { AVISO, EN_DISCO as base, boton, esperar, parte, sembrar } from './arnes.mjs';
import { inventar } from './inventadas.mjs';

const CUANTAS = Number(process.env.NOTAS ?? 300);
const notas = inventar(CUANTAS);
const LEJOS = notas[notas.findIndex((n, i) => i >= 150 && n.etiquetas.includes('reflexion'))].id;
const PRIMERA = `(() => { const tope = document.querySelector('.buscador').getBoundingClientRect().bottom; const f = [...document.querySelectorAll('.lista .nota')].find(l => l.getBoundingClientRect().bottom > tope); return { id: f.dataset.id, y: Math.round(f.getBoundingClientRect().top) }; })()`;
const cerca = (a, b, que) => { assert.equal(a.id, b.id, que); assert.ok(Math.abs(a.y - b.y) <= 3, `${que}: estaba en ${b.y} y quedó en ${a.y}`); };

await parte(`lista-${CUANTAS}`, CUANTAS > 1000 ? 8743 : 8742, async ({ c, v, paso }) => {
  const { js, hasta, ir } = v;
  await js(sembrar(notas));
  await js("localStorage.setItem('cuaderno:grupo', '')");
  await v.abrir();
  const bajar = async (filas) => { for (let i = 0; i < 60 && await js("document.querySelectorAll('.lista .nota').length") < filas; i++) { await js('scrollTo(0, document.body.scrollHeight)'); await esperar(60); } };

  await paso('bajando con el dedo aparecen todas, en orden y sin repetir', async () => {
    await v.tocar("document.querySelector('#navegacion a[href=\"#/notas\"]')");
    await hasta("document.querySelectorAll('.lista .nota').length === 60");
    await v.deslizar(600);
    await esperar(500);
    assert.ok(await js('scrollY') > 300, 'el dedo mueve la lista');
    await bajar(Math.min(CUANTAS, 900));
    const ids = await js("[...document.querySelectorAll('.lista .nota')].map(l => l.dataset.id)");
    assert.deepEqual(ids, notas.slice(0, ids.length).map((n) => n.id));
    assert.ok(ids.length >= Math.min(CUANTAS, 900));
  });

  await paso('cambiar un estado a mitad de la lista: se redibuja esa fila y nada se mueve', async () => {
    const n = notas.findIndex((x, i) => i > 120 && x.estado === 'abierta' && x.etiquetas.includes('reflexion'));
    const fila = `document.querySelector('.nota[data-id="${notas[n].id}"]')`;
    await js(`${fila}.scrollIntoView({ block: 'center' })`);
    await esperar(200);
    await js("document.querySelectorAll('.lista .nota').forEach(l => { l.marcada = true; })");
    const antes = await js(PRIMERA);
    await v.tocar(`${fila}.querySelector('.punto')`);
    await v.tocar(boton('Resuelta', '.menu-corto'));
    await hasta(`${AVISO}.includes('Guardada como resuelta')`);
    cerca(await js(PRIMERA), antes, 'la lista no salta');
    assert.equal(await js("[...document.querySelectorAll('.lista .nota')].filter(l => !l.marcada).length"), 1, 'solo se rehace una fila');
    assert.equal(await js(`(${base}).then(x => x.find(n => n.id === '${notas[n].id}').estado)`), 'resuelta');
    await v.tocar(boton('Deshacer', '#mensaje'));
    await hasta(`${fila}.className.includes('abierta')`);
    const vuelta = await js(`(${base}).then(x => x.find(n => n.id === '${notas[n].id}'))`);
    assert.deepEqual(vuelta, notas[n], 'Deshacer la deja idéntica, también su fecha de edición');
  });

  await paso('abrir una nota y volver con atrás: el mismo punto, con las mismas filas', async () => {
    await js(`document.querySelector('.nota[data-id="${LEJOS}"]').scrollIntoView({ block: 'center' })`);
    await esperar(250);
    const antes = await js(PRIMERA);
    const filas = await js("document.querySelectorAll('.lista .nota').length");
    await v.tocar(`document.querySelector('.nota[data-id="${LEJOS}"] .cuerpo')`);
    await hasta("!!document.querySelector('#vista textarea')");
    assert.equal(await js('scrollY'), 0);
    await v.atras();
    await esperar(150);
    cerca(await js(PRIMERA), antes, 'con el atrás de Android');
    assert.equal(await js("document.querySelectorAll('.lista .nota').length"), filas);
    // Y si en la nota se cambió algo, la fila ya lo muestra.
    await v.tocar(`document.querySelector('.nota[data-id="${LEJOS}"] .cuerpo')`);
    await hasta("!!document.querySelector('#vista textarea')");
    await js("(t => { t.focus(); t.setSelectionRange(0, 0); })(document.querySelector('#vista textarea'))");
    await v.escribir('Cambiada. ');
    await hasta("document.querySelector('.guardado').textContent === 'Guardado'");
    await v.tocar("document.querySelector('[aria-label=Volver]')");
    await hasta(`document.querySelector('.nota[data-id="${LEJOS}"]')?.innerText.startsWith('Cambiada. ')`);
    cerca(await js(PRIMERA), antes, 'con la flecha, después de editar');
  });

  await paso('si Android cierra la app con la nota abierta, atrás también vuelve al punto', async () => {
    const antes = await js(PRIMERA);
    await v.tocar(`document.querySelector('.nota[data-id="${LEJOS}"] .cuerpo')`);
    await hasta("!!document.querySelector('#vista textarea')");
    await v.cdp('Page.reload');
    await hasta("document.body.dataset.listo && !!document.querySelector('#vista textarea')", 'recarga en la nota', 9000);
    await v.atras();
    await esperar(400);
    cerca(await js(PRIMERA), antes, 'tras recargar');
  });

  await paso('mandar una nota abierta a la papelera vuelve a la lista en su sitio', async () => {
    const antes = await js(PRIMERA);
    await v.tocar(`document.querySelector('.nota[data-id="${LEJOS}"] .cuerpo')`);
    await hasta("!!document.querySelector('#vista textarea')");
    await v.tocar(boton('Papelera', '#vista'));
    await hasta("!!document.querySelector('.lista')");
    await esperar(200);
    assert.match(await js(AVISO), /En la papelera/, 'la confirmación sobrevive al cambio de pantalla');
    assert.equal(await js(`document.querySelector('.nota[data-id="${LEJOS}"]')`), null);
    const ahora = await js(PRIMERA);
    if (antes.id !== LEJOS) cerca(ahora, antes, 'la lista sigue en su punto');
    await v.tocar(boton('Deshacer', '#mensaje'));
    await hasta(`!!document.querySelector('.nota[data-id="${LEJOS}"]')`);
  });

  await paso('buscar: responde en cada letra, retira el aviso anterior y resalta', async () => {
    await js('scrollTo(0, 0)');
    const abierta = "[...document.querySelectorAll('.lista .nota.abierta')][0]";
    await v.tocar(`${abierta}.querySelector('.punto')`);
    await v.tocar(boton('Para retomar', '.menu-corto'));
    await hasta(`${AVISO}.includes('Guardada para retomar')`);
    await v.tocar('"#buscar"');
    await v.escribir('p');
    assert.equal(await js(AVISO), '', 'el aviso «Para retomar / Deshacer» no se queda al buscar');
    await v.escribir('aciencia');
    const esperadas = notas.filter((n) => /paciencia/i.test(n.texto)).length;
    assert.equal(await js("document.querySelector('.encabezado-lista p').textContent"), `${esperadas} notas`);
    assert.ok(await js("CSS.highlights.get('busqueda').size") > 0);
    await js("(b => { b.value = ''; b.dispatchEvent(new Event('input')); })(document.getElementById('buscar'))");
  });

  await paso('cambiar un filtro empieza arriba y conserva las cuentas exactas', async () => {
    await v.tocar(boton('Reflexiones', '.grupos'));
    const r = await js(`(${base}).then(x => x.filter(n => !n.borrada && n.etiquetas.includes('reflexion')).length)`);
    assert.equal(await js("document.querySelector('.encabezado-lista p').textContent"), `${r} reflexiones`);
    await v.tocar("document.querySelector('[data-filtro=\"e:resuelta\"]')");
    const q = await js(`(${base}).then(x => x.filter(n => !n.borrada && n.estado === 'resuelta' && n.etiquetas.includes('reflexion')).length)`);
    assert.equal(await js("document.querySelector('.encabezado-lista p').textContent"), `${q} reflexiones`);
  });

  await paso('con 6 veces menos procesador, tocar y ver el cambio no pasa de un cuarto de segundo', async () => {
    await js("localStorage.setItem('cuaderno:grupo', '')");
    await ir('#/'); await ir('#/notas');
    await v.cdp('Emulation.setCPUThrottlingRate', { rate: 6 });
    const tiempos = await js(`(async () => { const r = []; for (let i = 0; i < 5; i++) {
      const b = document.querySelectorAll('.lista .punto')[i]; const id = b.closest('.nota').dataset.id; const antes = b.firstChild.className; b.click();
      const t = performance.now(); [...document.querySelectorAll('.menu-corto button')].find(x => x.getAttribute('aria-checked') === 'false').click();
      while (document.querySelector('.nota[data-id="' + id + '"] .marca').className === antes) await new Promise(s => setTimeout(s, 1));
      await new Promise(s => requestAnimationFrame(() => setTimeout(s))); r.push(Math.round(performance.now() - t)); await new Promise(s => setTimeout(s, 150)); } return r.sort((a, b) => a - b); })()`);
    console.log(`  ${CUANTAS} notas: ${tiempos.join(', ')} ms`);
    assert.ok(tiempos[2] < 250, `mediana ${tiempos[2]} ms`);
    await v.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
  });

  await paso('sin errores en la consola', async () => assert.deepEqual(v.errores, []));
});
