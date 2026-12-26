// Dictar: sigue escuchando hasta que se detiene, con pausas para pensar, sin perder ni repetir
// palabras. Con los dos Chrome de Android: el que cierra en cada frase y el que ya sigue solo.
// CUADERNO=/ruta/a/la/3.1.0 lo corre contra esa versión, que debe fallar.
import assert from 'node:assert/strict';
import { AVISO, EN_DISCO as base, esperar, parte } from './arnes.mjs';
import { imitarVoz } from './voz-imitada.mjs';

const MODO = process.env.MODO ?? 'continuo';
const AGENTE = `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${MODO === 'frase' ? 150 : 159}.0.0.0 Mobile Safari/537.36`;
const antes = `Object.defineProperty(navigator, 'userAgent', { value: ${JSON.stringify(AGENTE)} });
  (${imitarVoz})(${JSON.stringify(MODO)}); try { localStorage.setItem('cuaderno:voz', 'si'); } catch {}`;

await parte(`dictado-${MODO}`, MODO === 'frase' ? 8751 : 8750, async ({ c, v, paso }) => {
  const { js, hasta, ir } = v;
  const DICTANDO = "document.getElementById('microfono').getAttribute('aria-pressed') === 'true'";
  const empezar = async () => { await v.tocar('"#microfono"'); await hasta('voz.lista()', 'está escuchando', 4000); };
  const decir = async (frase) => { assert.equal(await js('voz.lista()'), true, `nadie escuchaba al decir «${frase}»`); assert.equal(await js(`voz.decir(${JSON.stringify(frase)})`), true); };
  const parar = async () => { await v.tocar('"#microfono"'); await hasta(`!(${DICTANDO})`, 'se detuvo', 4000); };
  const limpio = async () => { await v.abrir(); await js("campo.value = ''; campo.dispatchEvent(new Event('input'))"); };

  await paso('varias frases con pausas para pensar, con un solo toque, sin repetir ni perder', async () => {
    await empezar();
    await decir('hoy caminé hasta el río');
    await esperar(900);
    await decir('y me acordé de la abuela');
    await esperar(400);
    await decir('de cómo contaba las cosas');
    assert.equal(await js(DICTANDO), true, 'sigue escuchando');
    await parar();
    assert.equal(await js('campo.value'), 'Hoy caminé hasta el río y me acordé de la abuela de cómo contaba las cosas');
    assert.equal(await js('voz.abiertas'), 0, 'al detener no queda el micrófono abierto');
  });

  await paso('se ve que escucha: lo que se va diciendo aparece mientras se habla', async () => {
    await limpio();
    await empezar();
    assert.match(await js("document.getElementById('dictando').innerText"), /Escuchando/);
    await js("voz.empezarFrase('esto lo estoy diciendo ahora')");
    assert.match(await js("document.getElementById('dictando').innerText"), /esto lo estoy diciendo ahora/);
    await v.foto(`80-dictando-${MODO}`);
    await parar();
    assert.equal(await js('campo.value'), 'Esto lo estoy diciendo ahora', 'al detener, la frase a medias también queda, una sola vez');
    assert.equal(await js("document.getElementById('dictando').hidden"), true);
  });

  await paso('silencios largos y cortes del navegador: vuelve a escuchar solo', async () => {
    await limpio();
    await empezar();
    await decir('primera parte');
    for (const corte of ['no-speech', undefined, 'aborted', 'network', 'audio-capture']) {
      await hasta('voz.lista()');
      await js(`voz.cortar(${JSON.stringify(corte)})`);
      await hasta(`voz.lista().then(l => l && ${DICTANDO})`, `se recupera de ${corte}`, 5000);
    }
    await decir('segunda parte');
    await parar();
    assert.equal(await js('campo.value'), 'Primera parte segunda parte');
    assert.equal(await js(AVISO), '', 'un corte que se resuelve solo no molesta con avisos');
  });

  await paso('si el navegador corta a mitad de una frase, lo que ya se oyó no se pierde', async () => {
    await limpio();
    await empezar();
    await js("voz.empezarFrase('iba diciendo algo')");
    await js("voz.cortar('network')");
    await decir('y seguí');
    await parar();
    assert.equal(await js('campo.value'), 'Iba diciendo algo y seguí');
  });

  await paso('decir dos veces lo mismo queda dos veces', async () => {
    await limpio();
    await empezar();
    await decir('no'); await decir('no'); await decir('no quiero');
    await parar();
    assert.equal(await js('campo.value'), 'No no no quiero');
  });

  await paso('el texto que ya estaba se respeta y lo dictado entra donde está el cursor', async () => {
    await limpio();
    await v.escribir('Mañana llamar a Marta. Luego #trabajo');
    await js("campo.setSelectionRange(22, 22)");
    await empezar();
    await decir('preguntarle por el taller');
    // Mientras se dicta también se puede escribir a mano.
    await js("campo.setSelectionRange(campo.value.length, campo.value.length)");
    await v.escribir(' ya');
    await parar();
    assert.equal(await js('campo.value'), 'Mañana llamar a Marta. Preguntarle por el taller Luego #trabajo ya');
  });

  await paso('Guardar mientras se dicta espera la última frase y la incluye', async () => {
    await limpio();
    await empezar();
    await decir('una idea');
    await js("voz.lista().then(() => voz.empezarFrase('con su final'))");
    await v.tocar('"#guardar"');
    await hasta(`/guardada/.test(${AVISO})`);
    assert.ok(await js(`(${base}).then(x => x.some(n => n.texto === 'Una idea con su final'))`));
    assert.equal(await js('campo.value'), '', 'nada llega tarde a la nota siguiente');
    assert.equal(await js(DICTANDO), false);
  });

  await paso('salir de Escribir o de la app detiene el micrófono y conserva lo dicho', async () => {
    await limpio();
    await empezar();
    await js("voz.empezarFrase('antes de cambiar de pantalla')");
    await ir('#/notas');
    await hasta('voz.abiertas === 0');
    await ir('#/');
    assert.equal(await js('campo.value'), 'Antes de cambiar de pantalla');
    await empezar();
    await js("voz.empezarFrase('antes de salir de la app')");
    const otra = await c.ventana();
    await otra.alFrente();
    await esperar(300);
    assert.equal(await js('voz.abiertas'), 0, 'en segundo plano no escucha');
    assert.equal(await js("localStorage.getItem('cuaderno:borrador')"), 'Antes de cambiar de pantalla antes de salir de la app', 'ya está a salvo en el borrador');
    await v.alFrente();
    await otra.cerrar();
    await hasta(`${AVISO}.includes('dictado se detuvo')`);
  });

  await paso('sin internet: lo dice, se detiene y no pierde lo escrito', async () => {
    await limpio();
    await v.escribir('Ya estaba');
    await v.sinRed(true);
    await js('voz.sinRed = true');
    await v.tocar('"#microfono"');
    await hasta(`${AVISO}.includes('Sin internet')`);
    assert.equal(await js(DICTANDO), false);
    assert.equal(await js('campo.value'), 'Ya estaba');
    await v.sinRed(false);
  });

  await paso('permiso negado: lo explica una vez y no insiste', async () => {
    await limpio();
    await js("voz.negado = true; navigator.permissions.query = async () => ({ state: 'denied' })");
    await v.tocar('"#microfono"');
    await hasta(`${AVISO}.includes('permiso')`);
    await esperar(1500);
    assert.equal(await js('voz.sesiones.length'), 1, 'no lo vuelve a pedir solo');
    assert.equal(await js(DICTANDO), false);
  });

  await paso('si el micrófono falla una y otra vez, se rinde y lo dice', async () => {
    await limpio();
    await empezar();
    await decir('esto sí');
    await js("voz.sinRed = true; voz.cortar('network')");
    await hasta(`!(${DICTANDO})`, 'se rinde', 20000);
    assert.match(await js(AVISO), /se detuvo/);
    assert.equal(await js('campo.value'), 'Esto sí');
    assert.ok(await js('voz.sesiones.length') < 12, 'sin insistir sin fin');
  });

  await paso('grabar una nota de voz y dictar no pelean por el micrófono', async () => {
    await limpio();
    await empezar();
    await v.tocar('"#voz"');
    await hasta("!document.getElementById('grabando').hidden");
    assert.equal(await js(DICTANDO), false);
    assert.equal(await js('voz.abiertas'), 0);
    await v.tocar('"#microfono"');
    await hasta('voz.lista()');
    assert.equal(await js("document.getElementById('grabando').hidden"), true);
    await parar();
  });

  await paso('sin errores en la consola', async () => assert.deepEqual(v.errores.filter((e) => !/ERR_INTERNET/.test(e)), []));
}, { sitio: process.env.CUADERNO, ventana: { antes } });
