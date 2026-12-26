// Reflexiones por un lado, simples notas y datos por el otro. Y los temas, que ordenan las primeras.
import assert from 'node:assert/strict';
import { AVISO, EN_DISCO as base, VISIBLE as visible, boton, esperar, parte, sembrar } from './arnes.mjs';
import { inventar } from './inventadas.mjs';

const DIA = 86400000;
const notas = inventar(300);
const esRef = (n) => n.etiquetas.includes('reflexion');
const nota = (id, texto, extra) => ({ ...notas[0], id, texto, etiquetas: [...texto.matchAll(/#([a-z]+)/g)].map((m) => m[1]), estado: 'abierta', ...extra });
const dia = (n) => { const d = new Date(Date.now() + n * DIA); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const FILA = (id) => `document.querySelector('.lista .nota[data-id="${id}"]')`;

await parte('grupos', 8745, async ({ v, paso }) => {
  const { js, hasta, ir, foto } = v;
  await js(sembrar(notas));
  await v.abrir();
  const disco = (id) => js(`(${base}).then(x => x.find(n => n.id === '${id}'))`);

  await paso('Reflexiones y Notas y datos se ven por separado, y solo las primeras llevan círculo', async () => {
    await ir('#/notas');
    await v.tocar(boton('Reflexiones', '.grupos'));
    assert.equal(await js("[...document.querySelectorAll('.lista .nota')].every(l => l.querySelector('.punto') && /#reflexion/.test(l.textContent))"), true);
    await v.tocar(boton('Notas y datos', '.grupos'));
    assert.equal(await js("document.querySelectorAll('.lista .punto, .lista .marca').length"), 0);
    assert.equal(await js("[...document.querySelectorAll('.lista .nota')].some(l => /#reflexion/.test(l.textContent))"), false);
    assert.doesNotMatch(await js("document.querySelector('.lista').textContent"), /Para retomar|Resuelta|Abierta/);
    assert.doesNotMatch(await js("document.querySelector('.filtros').innerText"), /Para retomar|Resuelta|Abierta/, 'tampoco se ofrece filtrar por estado');
    await foto('50-notas-y-datos');
    await ir('#/'); await ir('#/notas');
    assert.equal(await js("document.querySelector('.grupos [aria-pressed=true]').textContent.startsWith('Notas y datos')"), true, 'recuerda el grupo');
  });

  await paso('el filtro de un estado cuenta solo reflexiones, aunque haya simples notas con ese estado guardado', async () => {
    await ir('#/notas?estado=retomar');
    assert.equal(await js("document.querySelector('.encabezado-lista p').textContent"), `${notas.filter((n) => esRef(n) && n.estado === 'retomar').length} reflexiones`);
    await ir('#/notas?grupo=nota&tipo=pendiente');
    assert.equal(await js("document.querySelectorAll('.lista .nota').length"), Math.min(60, notas.filter((n) => !esRef(n) && /- \[ \]/.test(n.texto)).length), 'los pendientes con casilla siguen sirviendo');
  });

  await paso('el farol la pasa al otro grupo con un toque, y el estado guardado no se pierde', async () => {
    const simple = notas.find((n) => !esRef(n) && n.estado === 'retomar');
    await ir('#/notas?grupo=nota');
    await v.tocar(`${FILA(simple.id)}.querySelector('.farol')`);
    await hasta(`${AVISO}.includes('Guardada en Reflexiones')`);
    assert.equal(await js(FILA(simple.id)), null, 'sale de Notas y datos');
    let n = await disco(simple.id);
    assert.deepEqual([n.texto, n.estado], [`${simple.texto} #reflexion`, 'retomar']);
    await v.tocar(boton('Reflexiones', '.grupos'));
    await hasta(`!!${FILA(simple.id)}?.querySelector('.marca.retomar')`, 'recupera el estado que tenía');
    await v.tocar(`${FILA(simple.id)}.querySelector('.farol')`);
    await hasta(`${AVISO}.includes('Guardada en Notas y datos')`);
    n = await disco(simple.id);
    assert.deepEqual([n.texto, n.estado], [simple.texto, 'retomar'], 'de vuelta, idéntica');
  });

  await paso('en la nota abierta: elegir qué es, y el estado solo aparece en las reflexiones', async () => {
    const simple = notas.find((n) => !esRef(n) && n.estado === 'resuelta');
    await ir(`#/nota/${simple.id}`);
    assert.equal(await js("document.querySelector('.segmentos[aria-label=Estado]').checkVisibility()"), false);
    await v.tocar(boton('Reflexión', '.que-es'));
    await hasta("document.querySelector('.segmentos[aria-label=Estado]').checkVisibility()");
    assert.equal(await js("document.querySelector('.segmentos[aria-label=Estado] [aria-pressed=true]').textContent"), 'Resuelta');
    assert.match(await js("document.querySelector('#vista textarea').value"), / #reflexion$/);
    await v.tocar(boton('Nota o dato', '.que-es'));
    await hasta("!document.querySelector('.segmentos[aria-label=Estado]').checkVisibility()");
    assert.equal((await disco(simple.id)).texto, simple.texto);
  });

  await paso('abrir y cerrar notas sin tocarlas no las marca como editadas', async () => {
    const raras = [nota('espacios', '  con espacios al final  \n', { modificada: 5 }), nota('saltos', 'línea uno\r\nlínea dos', { modificada: 5 })];
    await js(sembrar(raras));
    await v.abrir();
    for (const r of raras) { await ir(`#/nota/${r.id}`); await hasta("!!document.querySelector('#vista textarea')"); await ir('#/notas'); await esperar(150); }
    for (const r of raras) assert.deepEqual(await disco(r.id), r);
  });

  await paso('Escribir y Domingo no traen simples notas para retomar; Vuelve sirve en las dos', async () => {
    const viejas = [nota('v1', `El wifi de la casa y otros datos que ocupan bastante espacio para parecer una idea ${'x'.repeat(40)}`, { creada: Date.now() - 90 * DIA, estado: 'retomar' }),
      nota('v2', 'Volver a pensar por qué me cuesta tanto pedir ayuda cuando de verdad la necesito #reflexion', { creada: Date.now() - 80 * DIA })];
    const vuelven = [nota('w1', 'Llamar al dentista', { vuelve: dia(0) }), nota('w2', 'Pensar el viaje #reflexion', { vuelve: dia(-1), estado: 'retomar' }),
      nota('w3', 'Ya hecha en la 2.3', { vuelve: dia(-1), estado: 'resuelta' })];
    await js(`(${base}).then(x => new Promise(r => { const p = indexedDB.open('cuaderno'); p.onsuccess = () => { const t = p.result.transaction('notas', 'readwrite'); t.objectStore('notas').clear(); t.oncomplete = () => { p.result.close(); r(); }; }; }))`);
    await js(sembrar([...viejas, ...vuelven, nota('s1', 'Comprar café', { creada: Date.now() - 1000 }), nota('s2', 'Una idea de esta semana #reflexion', { creada: Date.now() - 2000 })]));
    await js("localStorage.removeItem('cuaderno:reencuentro')");
    await v.abrir();
    assert.deepEqual(await js("[...document.querySelectorAll('#vuelven li a span')].map(s => s.textContent)"), ['Pensar el viaje #reflexion', 'Llamar al dentista'], 'lo dado por hecho en la 2.3 no reaparece');
    await foto('51-vuelven');
    await v.tocar("document.querySelectorAll('#vuelven .listo')[1]");
    await hasta("document.querySelectorAll('#vuelven li').length === 1");
    assert.deepEqual([(await disco('w1')).vuelve, (await disco('w1')).estado], [null, 'abierta']);
    await v.tocar("document.querySelectorAll('#vuelven .listo')[0]");
    await hasta("document.getElementById('vuelven').hidden");
    assert.equal((await disco('w2')).estado, 'resuelta');
    await js("localStorage.setItem('cuaderno:domingo-visto', '2999-01-01'); localStorage.removeItem('cuaderno:reencuentro')");
    for (let i = 0; i < 6; i++) {
      // La primera vez, la 2.3 había dejado una simple nota como idea de hoy.
      await js(i ? "localStorage.removeItem('cuaderno:reencuentro')" : `localStorage.setItem('cuaderno:reencuentro', '${dia(0)}|v1')`);
      await ir('#/mas'); await ir('#/');
      assert.match(await js("document.getElementById('reencuentro').innerText"), /pedir ayuda/, 'para releer, solo reflexiones');
    }
    await ir('#/domingo');
    const t = await js(visible);
    assert.match(t, /Reflexiones abiertas \(1\)/);
    assert.match(t.split('Reflexiones abiertas')[1].split('La semana por etiqueta')[0], /Una idea de esta semana/);
    assert.doesNotMatch(t.split('Reflexiones abiertas')[1].split('La semana por etiqueta')[0], /café/);
  });

  await paso('el botón Reflexión de Escribir pone la etiqueta sin ensuciar lo que se escribe', async () => {
    await ir('#/');
    await js('campo.focus()');
    await v.escribir('El tiempo no se gana, se elige');
    await v.tocar(boton('Reflexión', '#sugerencias'));
    assert.equal(await js('campo.value'), 'El tiempo no se gana, se elige');
    assert.equal(await js(`${boton('Reflexión', '#sugerencias')}.getAttribute('aria-pressed')`), 'true');
    await foto('52-escribir-reflexion');
    await v.tocar('"#guardar"');
    await hasta(`${AVISO}.includes('Reflexión guardada')`);
    assert.ok(await js(`(${base}).then(x => x.some(n => n.texto === 'El tiempo no se gana, se elige #reflexion' && n.estado === 'abierta'))`));
    assert.equal(await js(`${boton('Reflexión', '#sugerencias')}.getAttribute('aria-pressed')`), 'false', 'la siguiente empieza como simple nota');
  });

  // --- Temas ---
  const sueltas = ['El miedo a empezar se parece al frío del agua', 'Tengo miedos que ya no son míos', 'Quizás el miedo sea otra forma de atención',
    'Mi abuela hablaba poco y escuchaba mucho', 'La atención es lo más raro que se puede regalar', 'Presté atención y el día duró más', 'Nadar me quita el ruido', 'Hay un ruido que solo se oye de noche'];
  await paso('Temas reúne las reflexiones que comparten una palabra, y explica cuál', async () => {
    await js(sembrar(sueltas.map((t, i) => nota(`t${i}`, `${t} #reflexion`, { creada: Date.now() - (40 - i) * DIA }))));
    await js(sembrar([nota('t9', 'Pagar el seguro contra el miedo')]));
    await v.abrir();
    await ir('#/notas?grupo=reflexion');
    await v.tocar("document.querySelector('.grupos button:nth-child(2)')").catch(() => {});
    await ir('#/temas');
    const nombres = await js("[...document.querySelectorAll('.tema strong')].map(s => s.textContent)");
    assert.ok(nombres.includes('miedo') && nombres.includes('atención'), nombres.join());
    assert.ok(!nombres.some((n) => ['tengo', 'hay', 'otra'].includes(n)), 'las palabras comunes no son temas');
    await foto('53-temas');
    await v.tocar(`[...document.querySelectorAll('.tema a')].find(a => a.textContent.startsWith('miedo'))`);
    await hasta("!!document.querySelector('.tema-abierto')");
    assert.deepEqual(await js("[...document.querySelectorAll('.lista .nota')].map(l => l.dataset.id)"), ['t0', 't1', 't2'], 'singular y plural, de la más vieja a la más nueva, sin la simple nota');
    const marcadas = await js("[...CSS.highlights.get('busqueda')].map(String)");
    assert.ok(marcadas.length >= 3 && marcadas.every((m) => /^miedos?$/.test(m)), `resalta la palabra: ${marcadas}`);
  });
  await paso('con un toque todas llevan su etiqueta, el tema queda ordenado y se puede deshacer', async () => {
    await v.tocar(boton('Poner #miedo a las 3', '.tema-abierto'));
    await hasta(`${AVISO}.includes('3 notas guardadas con #miedo')`);
    assert.ok(await js(`(${base}).then(x => ['t0','t1','t2'].every(i => x.find(n => n.id === i).texto.endsWith('#reflexion #miedo')))`));
    assert.match(await js("document.querySelector('.tema-abierto').innerText"), /Todas tienen ya #miedo/);
    await v.atras();
    await hasta("!!document.querySelector('.temas')");
    assert.match(await js(visible), /Ya con etiqueta \(1\)/);
    await v.tocar("[...document.querySelectorAll('.tema')].find(t => t.textContent.startsWith('atención')).querySelector('button')");
    assert.equal(await js("[...document.querySelectorAll('.tema strong')].some(s => s.textContent === 'atención')"), false, 'un tema que no interesa se puede ocultar');
    await v.tocar(boton('Volver a mostrar', '#vista'));
    assert.equal(await js("[...document.querySelectorAll('.tema strong')].some(s => s.textContent === 'atención')"), true);
  });
  await paso('sin errores en la consola', async () => assert.deepEqual(v.errores, []));
});
