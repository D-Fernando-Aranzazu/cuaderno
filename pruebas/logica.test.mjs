import test from 'node:test';
import assert from 'node:assert/strict';
import { cambiarEtiqueta, contar, enCurso, extraer, sinEtiqueta, sugerir } from '../js/etiquetas.js';
import { completarParejas, fundir, relevar, tejer, unirTextos } from '../js/lazos.js';
import { cambiosListo, cambiosVuelta, conEtiquetas, crearNota, enBreve, esReflexion, porVolver, textoEnGrupo } from '../js/notas.js';
import { filtrar } from '../js/busqueda.js';
import { candidatas, notaVieja, reencuentro, resumenSemana, sinCopia, ultimaCon, vuelvenHoy } from '../js/resumen.js';
import { apariciones } from '../js/resaltar.js';
import { AVISOS, crearDictado, ponerDictado, sabeSeguir } from '../js/dictado.js';
import { etiquetaDe, hablaDe, parecidas, raiz, temas } from '../js/temas.js';
import { alternarTarea, desmarcar, ponerTarea, seguirLista, tienePendientes } from '../js/tareas.js';
import { claveDia, cuandoVuelve, enUnMes, haceCuanto, haceUnMes, inicioSemana, nombreDia, opcionesVuelta } from '../js/fechas.js';

const f = (a, m, d, h = 10) => new Date(a, m - 1, d, h).getTime();
const nota = (texto, creada, extra = {}) => crearNota(texto, { creada, modificada: creada, ...extra });

test('extrae etiquetas con tildes, eñes y puntuación', () => {
  assert.deepEqual(extraer('#Spinoza y (#mesa), #año-nuevo. #reflexión #reflexion'),
    ['spinoza', 'mesa', 'año-nuevo', 'reflexión']);
});
test('no confunde enlaces, números ni palabras pegadas con etiquetas', () => {
  assert.deepEqual(extraer('https://a.co/x?y=#parte #1 correo#no ##no C# #libro/etica'), ['libro/etica']);
});
test('contar une formas con y sin tilde', () => {
  const c = contar([nota('#reflexión', 1), nota('#reflexion', 2), nota('#reflexion #gym', 3)]);
  assert.deepEqual(c.map((x) => [x.etiqueta, x.total]), [['reflexion', 3], ['gym', 1]]);
});
test('sugiere mientras se escribe', () => {
  const t = 'idea #sp';
  assert.deepEqual(enCurso(t, t.length), { inicio: 5, parcial: 'sp' });
  assert.equal(enCurso('idea #sp ', 9), null);
  const c = contar([nota('#spinoza #mesa #casa', 1)]);
  assert.deepEqual(sugerir('sp', c).map((x) => x.etiqueta), ['spinoza']);
  assert.deepEqual(sugerir('esa', c).map((x) => x.etiqueta), ['mesa']);
});
test('añadir etiquetas no repite', () => {
  assert.equal(conEtiquetas('hola #gym', ['#gym', 'mesa']), 'hola #gym #mesa');
});
test('búsqueda: sin tildes, varias palabras, etiqueta a medias y estado', () => {
  const ns = [nota('La razón y el deseo #spinoza', 1), nota('Comprar pan #compras', 2, { estado: 'resuelta' })];
  assert.equal(filtrar(ns, { consulta: 'deseo RAZON' }).length, 1);
  assert.equal(filtrar(ns, { consulta: '#spi' }).length, 1);
  assert.equal(filtrar(ns, { consulta: '#' }).length, 2);
  assert.equal(filtrar(ns, { consulta: 'pan', estado: 'abierta' }).length, 0);
  assert.equal(filtrar(ns, { estado: 'resuelta' }).length, 0, 'el estado guardado de una simple nota no cuenta');
  const mezcla = [...ns, nota('Idea #reflexión', 3, { estado: 'resuelta' }), nota('Otra #reflexion/etica', 4)];
  assert.deepEqual(['reflexion', 'nota'].map((grupo) => filtrar(mezcla, { grupo }).length), [2, 2]);
  assert.equal(filtrar(mezcla, { estado: 'resuelta' }).length, 1);
});
test('semana de lunes a domingo, incluidas las 23:59 del domingo', () => {
  assert.equal(claveDia(inicioSemana(f(2026, 12, 27, 23))), '2026-12-21');
  const ns = [nota('a #gym #mesa', f(2026, 12, 21, 0)), nota('b #gym', f(2026, 12, 27, 23), { estado: 'resuelta' }),
    nota('c', f(2026, 12, 23)), nota('fuera #gym', f(2026, 12, 28, 0)), nota('vieja', f(2026, 12, 20, 23))];
  const r = resumenSemana(ns, f(2026, 12, 27));
  assert.equal(r.total, 3);
  assert.deepEqual(r.conteo.map((c) => [c.etiqueta, c.total]), [['gym', 2], ['mesa', 1]]);
  assert.equal(r.grupos[0].notas.length, 2);
  assert.equal(r.sinEtiqueta.length, 1);
  assert.equal(r.abiertas.length, 0, 'las simples notas no quedan abiertas');
  assert.equal(r.abiertasAntes, 0);
  assert.deepEqual(r.porDia.map((d) => d.total), [1, 0, 1, 0, 0, 0, 1]);
});
test('nota vieja: solo de hace más de un mes y prefiere ideas', () => {
  const hoy = f(2026, 12, 27);
  assert.equal(notaVieja([nota('nueva', f(2026, 12, 1))], hoy), null);
  const larga = `Una idea larga ${'x'.repeat(60)}`;
  const idea = nota(`${larga} #reflexion`, f(2026, 5, 1));
  const ns = [idea, nota('corta #reflexion', f(2026, 5, 2)), nota(larga, f(2026, 5, 3))];
  assert.deepEqual(candidatas(ns, hoy), [idea]);
  assert.equal(notaVieja([ns[1]], hoy), ns[1]);
  assert.equal(notaVieja([ns[2]], hoy), null, 'una simple nota nunca sale para retomar');
  const hecha = nota(`${larga} #reflexion`, f(2026, 5, 4), { estado: 'resuelta' });
  assert.deepEqual(candidatas([hecha, idea], hoy), [idea], 'primero las que siguen sin resolver');
  assert.deepEqual(candidatas([hecha], hoy), [hecha]);
  assert.equal(notaVieja(ns, hoy, { evitar: idea.id }), idea);
});
test('el reencuentro prefiere el aniversario', () => {
  const largo = `${'y'.repeat(70)} #reflexion`;
  const a = nota(largo, f(2025, 12, 27));
  assert.equal(reencuentro([nota(largo, f(2026, 3, 3)), a, nota(largo, f(2026, 4, 3))], f(2026, 12, 27)), a);
});
test('lo último con una etiqueta', () => {
  const ns = [nota('50 lb #gym', 5), nota('55 lb #gym', 9), nota('x', 20)];
  assert.equal(ultimaCon(ns, 'gym').texto, '55 lb #gym');
  assert.equal(ultimaCon(ns, 'nada'), null);
});
test('fechas relativas y fin de mes', () => {
  assert.equal(claveDia(haceUnMes(f(2026, 3, 31))), '2026-02-28');
  assert.equal(haceCuanto(f(2025, 12, 23), f(2026, 12, 23)), 'hace 1 año');
  assert.equal(haceCuanto(f(2026, 8, 24), f(2026, 12, 23)), 'hace 3 meses');
  assert.equal(haceCuanto(f(2026, 12, 9), f(2026, 12, 23)), 'hace 2 semanas');
});
test('días para volver: sin repetidos y siempre en el futuro', () => {
  const dias = (...d) => opcionesVuelta(f(...d)).map((o) => [o.texto, o.dia]);
  assert.deepEqual(dias(2026, 12, 24), [['Mañana', '2026-12-25'], ['El domingo', '2026-12-27'], ['En una semana', '2026-12-31'], ['En un mes', '2027-01-24']]);
  // Sábado: mañana ya es domingo, se ofrece el siguiente.
  assert.deepEqual(dias(2026, 12, 26)[1], ['El otro domingo', '2027-01-03']);
  // Domingo: el siguiente cae justo en una semana y no se repite.
  assert.deepEqual(dias(2026, 12, 27).map((o) => o[0]), ['Mañana', 'El otro domingo', 'En un mes']);
  assert.equal(claveDia(enUnMes(f(2027, 1, 31))), '2027-02-28');
  assert.equal(claveDia(enUnMes(f(2026, 12, 31))), '2027-01-31');
});
test('cuándo vuelve una nota, en palabras', () => {
  const hoy = f(2026, 12, 24);
  assert.deepEqual(['2026-12-20', '2026-12-24', '2026-12-25', '2026-12-30', '2026-12-31', '2027-01-24'].map((d) => cuandoVuelve(d, hoy)),
    ['hoy', 'hoy', 'mañana', 'el miércoles', 'el 31 de diciembre', 'el 24 de enero de 2027']);
  assert.equal(nombreDia(f(2026, 12, 25), hoy), 'Mañana');
});
test('vuelven hoy: también las atrasadas, nunca las resueltas ni las de la papelera', () => {
  const hoy = f(2026, 12, 24);
  const v = (texto, vuelve, extra) => nota(texto, 1, { vuelve, estado: 'retomar', ...extra });
  const ns = [v('hoy', '2026-12-24'), v('atrasada', '2026-12-20'), v('mañana', '2026-12-25'), v('hecha', '2026-12-24', { estado: 'resuelta' }), v('tirada', '2026-12-24', { borrada: 5 }), nota('sin día', 1)];
  assert.deepEqual(vuelvenHoy(ns, hoy).map((n) => n.texto), ['atrasada', 'hoy']);
  assert.equal(filtrar(ns, { tipo: 'vuelve' }).length, 3);
  assert.equal(porVolver(ns[5]), false);
});
test('repetir una lista la deja por hacer, y en breve no muestra corchetes', () => {
  assert.equal(desmarcar('Mercado\n- [x] pan\n  - [ ] leche #compras'), 'Mercado\n- [ ] pan\n  - [ ] leche #compras');
  assert.equal(desmarcar('50 lb: 12, 9 [x]'), '50 lb: 12, 9 [x]');
  assert.equal(enBreve(nota('- [x] pan\n- [ ] leche', 1)), 'pan\nleche');
});
test('resaltar encuentra palabras sin tildes en su lugar exacto', () => {
  const t = '🚶 Camión y ACCIÓN';
  assert.deepEqual(apariciones(t, ['ion']).map(([a, b]) => t.slice(a, b)), ['ión', 'IÓN']);
  assert.deepEqual(apariciones('Camio\u0301n', ['ion']).map(([a, b]) => 'Camio\u0301n'.slice(a, b)), ['io\u0301n']);
  assert.deepEqual(apariciones(t, ['']), []);
});
test('tareas: marcar, detectar pendientes y seguir la lista', () => {
  const t = 'Mercado\n- [ ] pan\n- [x] leche';
  assert.equal(tienePendientes(t), true);
  assert.equal(alternarTarea(t, 1), 'Mercado\n- [x] pan\n- [x] leche');
  assert.equal(tienePendientes(alternarTarea(t, 1)), false);
  assert.deepEqual(ponerTarea('pan', 3), { texto: '- [ ] pan', cursor: 9 });
  assert.deepEqual(ponerTarea('', 0), { texto: '- [ ] ', cursor: 6 });
  assert.deepEqual(seguirLista('- [ ] pan\n', 10), { texto: '- [ ] pan\n- [ ] ', cursor: 16 });
  assert.deepEqual(seguirLista('- [ ] pan\n- [ ] \n', 17), { texto: '- [ ] pan\n', cursor: 10 });
  assert.equal(seguirLista('hola\n', 5), null);
});
test('filtrar por lo que contiene la nota', () => {
  const ns = [nota('- [ ] pan', 1), nota('https://a.co', 2), nota('', 3, { adjuntos: [{ id: 'x', tipo: 'imagen' }] })];
  assert.deepEqual(['pendiente', 'enlace', 'foto', 'audio'].map((tipo) => filtrar(ns, { tipo }).length), [1, 1, 1, 0]);
});
test('recordar la copia solo cuando hace falta', () => {
  const hoy = f(2026, 12, 23);
  const diez = Array.from({ length: 10 }, () => nota('x', f(2026, 12, 20)));
  assert.equal(sinCopia(diez.slice(1), 0, hoy), 0);
  assert.equal(sinCopia(diez, 0, hoy), 10);
  assert.equal(sinCopia(diez, f(2026, 12, 18), hoy), 0); // copia de hace 5 días
  assert.equal(sinCopia(diez, f(2026, 12, 10), hoy), 10);
  assert.equal(sinCopia(diez, f(2026, 12, 21), f(2027, 1, 23)), 0); // nada nuevo desde la copia
});
test('una reflexión es la que lleva #reflexion, con o sin tilde', () => {
  assert.deepEqual(['#reflexion', 'x #Reflexión', '#reflexion/etica', '#reflexiones', 'reflexion', ''].map((t) => esReflexion(nota(t, 1))), [true, true, true, false, false, false]);
});
test('quitar una etiqueta: desaparece si es etiqueta, queda la palabra si es parte de la frase', () => {
  const sin = (t) => sinEtiqueta(t, 'reflexion');
  assert.equal(sin('El miedo pesa #reflexion'), 'El miedo pesa');
  assert.equal(sin('El miedo pesa #gym #Reflexión #mesa'), 'El miedo pesa #gym #mesa');
  assert.equal(sin('#reflexion El miedo'), 'El miedo');
  assert.equal(sin('#reflexion\nEl miedo'), 'El miedo');
  assert.equal(sin('El miedo\n#reflexion\npesa'), 'El miedo\npesa');
  assert.equal(sin('Mi #reflexion de hoy es corta'), 'Mi reflexion de hoy es corta');
  assert.equal(sin('Uno #reflexion\ndos #reflexion'), 'Uno\ndos');
  assert.equal(sin('Idea #reflexion/etica'), 'Idea #etica');
  assert.equal(sin('https://a.co/#reflexion y #reflexiones'), 'https://a.co/#reflexion y #reflexiones');
  assert.equal(sin('#reflexion'), 'reflexion', 'nunca deja la nota vacía');
  assert.equal(sinEtiqueta('#reflexion', 'reflexion', true), '', 'salvo que tenga una foto');
  assert.equal(sin('sin nada  '), 'sin nada  ', 'si no está, el texto no se toca');
});
test('ir y volver de grupo deja el texto como estaba', () => {
  for (const t of ['Hola', 'Hola #gym', 'uno\ndos', '- [ ] pan\n- [x] leche', 'https://a.co/x?y=#z']) {
    const ida = textoEnGrupo(t, 'reflexion');
    assert.ok(esReflexion(nota(ida, 1)), ida);
    assert.equal(textoEnGrupo(ida, 'nota'), t);
    assert.equal(textoEnGrupo(ida, 'reflexion'), ida, 'pedirlo dos veces no la repite');
  }
});
test('Vuelve: la reflexión queda para retomar; la simple nota conserva su estado y Listo la suelta', () => {
  assert.deepEqual(cambiosVuelta(nota('x #reflexion', 1), '2026-12-27'), { vuelve: '2026-12-27', estado: 'retomar' });
  assert.deepEqual(cambiosVuelta(nota('x', 1, { estado: 'retomar' }), '2026-12-27'), { vuelve: '2026-12-27' });
  const hecha = nota('x', 1, { estado: 'resuelta', vuelve: '2026-12-01' });
  assert.equal(porVolver(hecha), false, 'lo que se dio por hecho en la 2.3 no reaparece');
  assert.equal(porVolver({ ...hecha, ...cambiosVuelta(hecha, '2026-12-27') }), true, 'pero se puede volver a pedir');
  assert.deepEqual([cambiosListo(nota('x', 1)), cambiosListo(nota('x #reflexion', 1))], [{ vuelve: null }, { estado: 'resuelta' }]);
});
test('temas: junta singular y plural, y no mezcla palabras distintas', () => {
  for (const [a, b] of [['miedo', 'miedos'], ['razón', 'razones'], ['voz', 'voces'], ['padre', 'padres'], ['ciudad', 'ciudades'], ['clase', 'clases'], ['decisión', 'decisiones'], ['noche', 'noches'], ['ley', 'leyes'], ['viaje', 'viajes']]) assert.equal(raiz(a), raiz(b), a);
  for (const [a, b] of [['casa', 'caso'], ['puerto', 'puerta'], ['modo', 'moda'], ['mar', 'marea']]) assert.notEqual(raiz(a), raiz(b), a);
});
test('temas: palabras propias de las reflexiones, sin las comunes ni las de los datos', () => {
  const r = (t, i) => nota(`${t} #reflexion`, i);
  const ns = [r('Tengo miedo de decidir', 1), r('Los miedos cambian', 2), r('Decidir con miedo es decidir a medias', 3), r('Mi abuela hablaba poco', 4), r('Me gusta el café', 5), r('El café de la abuela', 6),
    r('Nadar solo', 7), r('Otra cosa distinta', 8), r('Lluvia', 9), ...Array.from({ length: 40 }, (_, i) => nota(`Comprar café ${i}`, 100 + i)), nota('El miedo cuesta', 200)];
  const hallados = temas(ns, { minimo: 2 });
  const nombres = hallados.map((t) => t.nombre);
  assert.equal(nombres[0], 'miedo');
  assert.ok(nombres.includes('abuela'));
  assert.ok(!nombres.includes('café'), 'es más propia de las compras');
  assert.ok(!nombres.some((n) => ['tengo', 'cosa', 'solo', 'poco', 'reflexion'].includes(n)));
  assert.equal(hallados[0].notas.length, 3, 'la simple nota no cuenta');
  assert.deepEqual(hallados[0].junto, ['decidir'], 'dos palabras que van juntas son un tema');
  assert.equal(hablaDe(ns[1], raiz('miedo')), true);
  assert.deepEqual(temas(ns, { minimo: 2, descartados: new Set([raiz('miedo')]) }).some((t) => t.nombre === 'miedo'), false);
});
test('temas: al poner la etiqueta el tema queda ordenado, y se usa la que ya existía', () => {
  const ns = [nota('El miedo #reflexion #miedos', 1), nota('Con miedo #reflexion', 2), nota('Sin miedo #reflexion', 3), nota('Otra #reflexion', 4), nota('Y otra más #reflexion', 5), nota('Una distinta #reflexion', 6), nota('Algo aparte #reflexion', 7), nota('Lo último #reflexion', 8), nota('Punto #reflexion', 9)];
  const [t] = temas(ns);
  assert.equal(t.sinEtiqueta, 2);
  assert.equal(etiquetaDe(ns, t.clave), 'miedos');
  const puestas = ns.map((n) => (hablaDe(n, t.clave) ? nota(conEtiquetas(n.texto, ['miedos']), n.creada) : n));
  assert.equal(temas(puestas)[0].sinEtiqueta, 0);
});
const ids = (l) => [...l].map((n) => n.id ?? n);
const con = (id, creada, extra) => nota(`Nota ${id}`, creada, { id, ...extra });
test('el hilo sale completo y en orden desde cualquiera de sus notas', () => {
  const ns = [con('d', 4, { continua: 'c' }), con('a', 1), con('c', 3, { continua: 'b' }), con('b', 2, { continua: 'a' }), con('x', 9)];
  const l = tejer(ns);
  for (const id of ['a', 'b', 'c', 'd']) assert.deepEqual(ids(l.hilo(id)), ['a', 'b', 'c', 'd'], id);
  assert.deepEqual(l.hilo('x'), []);
  // Con dos continuaciones, cada rama va seguida.
  const ramas = tejer([con('a', 1), con('b', 2, { continua: 'a' }), con('c', 3, { continua: 'a' }), con('b2', 4, { continua: 'b' })]);
  assert.deepEqual(ids(ramas.hilo('c')), ['a', 'b', 'b2', 'c']);
});
test('el hilo resiste notas que faltan, en la papelera o en círculo', () => {
  const falta = tejer([con('b', 2, { continua: 'no-existe' }), con('c', 3, { continua: 'b' }), con('d', 4, { continua: 'no-existe' })]);
  assert.deepEqual(ids(falta.hilo('c')), ['b', 'c', 'd'], 'siguen juntas aunque falte el origen');
  const tirada = tejer([con('a', 1), con('b', 2, { continua: 'a', borrada: 5 }), con('c', 3, { continua: 'b' })]);
  assert.deepEqual(ids(tirada.hilo('a')), ['a', 'c']);
  const circulo = tejer([con('a', 1, { continua: 'b' }), con('b', 2, { continua: 'a' }), con('s', 3, { continua: 's' })]);
  assert.deepEqual(ids(circulo.hilo('a')).sort(), ['a', 'b']);
  assert.deepEqual(circulo.hilo('s'), []);
  assert.deepEqual(tejer([]).hilo('nada'), []);
});
test('conexiones: basta con que lo diga una; ignora las que no existen, la papelera y a sí misma', () => {
  const l = tejer([con('a', 1, { conexiones: ['b', 'nadie', 'a', 'z'] }), con('b', 2), con('z', 3, { borrada: 9 }), con('c', 4, { continua: 'b', conexiones: ['b'] })]);
  assert.deepEqual([ids(l.conectadas('a')), ids(l.conectadas('b')), ids(l.conectadas('z'))], [['b'], ['a', 'c'], ['a']]);
  assert.deepEqual([...l.juntas('b')].sort(), ['a', 'c'], 'por el hilo y por conexión cuenta una vez');
});
test('unir textos no pierde palabras y junta las etiquetas al final', () => {
  assert.equal(unirTextos(['El miedo #reflexion #mesa', 'Sigue el miedo\ncon dos líneas #reflexion', 'Mi #gym de hoy']), 'El miedo\n\nSigue el miedo\ncon dos líneas\n\nMi #gym de hoy #reflexion #mesa');
  assert.equal(unirTextos(['- [ ] pan', '- [x] leche #compras']), '- [ ] pan\n\n- [x] leche #compras');
  assert.equal(unirTextos(['#a', '#b']), '#a #b');
  assert.equal(unirTextos(['', 'Pie de foto']), 'Pie de foto');
  assert.equal(unirTextos(['Voy por el #1', 'fin']), 'Voy por el #1\n\nfin', '#1 no es etiqueta: se queda en su sitio');
  assert.equal(unirTextos(['Ver https://a.co/#parte', 'fin']), 'Ver https://a.co/#parte\n\nfin');
});
test('fundir: la que queda reúne fotos, estado, día y lazos de todas', () => {
  const foto = (id) => ({ id, tipo: 'imagen', mime: 'image/webp' });
  const r = fundir([con('a', 1, { texto: 'A', adjuntos: [foto('f1')], conexiones: ['b', 'x'], continua: 'c' }),
    nota('B #reflexion', 2, { id: 'b', estado: 'resuelta', adjuntos: [foto('f1'), foto('f2')], conexiones: ['a', 'y'], fijada: true, continua: 'o' }),
    nota('C', 3, { id: 'c', vuelve: '2026-12-27' })]);
  assert.deepEqual(r, { texto: 'A\n\nB\n\nC #reflexion', adjuntos: [foto('f1'), foto('f2')], estado: 'retomar', vuelve: '2026-12-27', fijada: true, continua: 'o', conexiones: ['x', 'y'] });
  assert.deepEqual(relevar(con('h', 9, { continua: 'b', conexiones: ['a', 'b'] }), new Set(['b', 'c']), 'a'), { continua: 'a', conexiones: ['a'] });
  assert.deepEqual(relevar(con('h', 9), new Set(['b']), 'a'), {});
});
test('al unir copias la pareja queda escrita en las dos, sin contar como edición', () => {
  const b = nota('b', 5, { id: 'b' });
  const r = completarParejas([b], [con('a', 9, { conexiones: ['b', 'no-existe'] })]);
  assert.deepEqual(r.map((n) => [n.id, n.conexiones, n.modificada]), [['a', ['b', 'no-existe'], 9], ['b', ['a'], 5]]);
});
test('renombrar una etiqueta en su sitio, sin repetir la que ya estaba', () => {
  assert.equal(cambiarEtiqueta('Hoy #gimnasio y ya', 'gimnasio', 'gym'), 'Hoy #gym y ya');
  assert.equal(cambiarEtiqueta('Press #Gimnasio #gym', 'gimnasio', 'gym'), 'Press #gym');
  assert.equal(cambiarEtiqueta('Leí #libro/etica #libros', 'libro', 'lectura'), 'Leí #lectura/etica #libros');
  assert.equal(cambiarEtiqueta('Idea #Reflexión', 'reflexion', 'reflexion'), 'Idea #reflexion');
  assert.equal(cambiarEtiqueta('https://a.co/x?y=#gym #gym', 'gym', 'fuerza'), 'https://a.co/x?y=#gym #fuerza');
});
test('parecidas: por palabras poco comunes, y dice cuáles', () => {
  const ns = [nota('El miedo a decidir', 1), nota('Decidir sin miedo', 2), nota('Comprar pan', 3), nota('Leí a Spinoza #spinoza', 4), nota('El deseo #spinoza', 5), ...Array.from({ length: 60 }, (_, i) => nota(`Pan número ${i}`, 10 + i))];
  const [p] = parecidas(ns, ns[0]);
  assert.equal(p.nota, ns[1]);
  assert.deepEqual([...p.comparte].sort(), ['decidir', 'miedo']);
  assert.deepEqual(parecidas(ns, ns[3]).map((x) => x.nota.texto), ['El deseo #spinoza']);
  assert.deepEqual(parecidas(ns, ns[2]), [], 'una palabra que está en todas no une');
  assert.deepEqual(parecidas(ns, ns[0], { evitar: new Set([ns[1].id]) }), []);
});

test('lo dictado entra con sus espacios y mayúsculas, sin tocar lo que ya estaba', () => {
  const p = (texto, dicho, cursor = texto.length) => ponerDictado(texto, cursor, dicho).texto;
  assert.equal(p('', 'hola'), 'Hola');
  assert.equal(p('Hola', 'qué tal'), 'Hola qué tal');
  assert.equal(p('Hola. ', 'qué tal'), 'Hola. Qué tal');
  assert.equal(p('Lista:\n', 'pan'), 'Lista:\nPan');
  assert.equal(p('Ir al taller', 'mañana', 2), 'Ir mañana al taller');
  assert.equal(p('Ir al taller', 'mañana', 3), 'Ir mañana al taller');
  assert.equal(p('Voy , luego', 'a casa', 4), 'Voy a casa, luego');
  assert.equal(p('', '¿vienes?'), '¿Vienes?');
  assert.equal(p('Uno', 'dos punto y aparte tres nuevo párrafo cuatro punto y seguido cinco'), 'Uno dos.\nTres\nCuatro. Cinco');
  assert.equal(p('Uno', 'punto y aparte'), 'Uno.\n');
  assert.equal(p('Uno', 'un punto importante'), 'Uno un punto importante', 'la palabra punto sola no es una orden');
  const { texto, cursor } = ponerDictado('Ir al taller', 2, 'mañana');
  assert.equal(texto.slice(0, cursor), 'Ir mañana');
});
test('qué Chrome sabe seguir escuchando', () => {
  const a = (v, so) => `Mozilla/5.0 (${so}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Mobile Safari/537.36`;
  assert.deepEqual([156, 157, 160].map((v) => sabeSeguir(a(v, 'Linux; Android 10; K'))), [false, true, true]);
  assert.equal(sabeSeguir(a(120, 'Windows NT 10.0; Win64; x64')), true);
  assert.equal(sabeSeguir('Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0'), false);
});

/** Un reconocedor de mentira y un reloj que se adelanta a mano. */
function montarDictado(t, extra = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const m = { sesiones: [], dicho: [], estados: [], avisos: [], abre: true };
  class Motor {
    constructor() { m.sesiones.push(this); this.vivo = true; }
    start() { if (m.abre) this.onaudiostart(); }
    oir(...resultados) { this.onresult({ results: resultados.map(([t2, isFinal]) => Object.assign([{ transcript: t2 }], { isFinal })) }); }
    fin(error) { if (!this.vivo) return; this.vivo = false; if (error) this.onerror({ error }); this.onend(); }
    stop() { m.detenidas = (m.detenidas ?? 0) + 1; if (!m.noResponde) this.fin(); }
    abort() { this.fin('aborted'); }
  }
  m.d = crearDictado({ Motor, continuo: true, alTexto: (x) => m.dicho.push(x), alEstado: (e) => m.estados.push(e), alAviso: (a) => m.avisos.push(a), ...extra });
  m.ultima = () => m.sesiones.at(-1);
  const respirar = async () => { for (let i = 0; i < 12; i++) await null; };
  m.pasar = async (ms) => { await respirar(); t.mock.timers.tick(ms); await respirar(); };
  return m;
}
test('dictado: una hora de frases y silencios con un solo toque', async (t) => {
  const m = montarDictado(t);
  m.d.empezar();
  for (let i = 0; i < 240; i++) { // cada 15 segundos el navegador corta por silencio
    if (i % 4 === 0) m.ultima().oir([`frase ${i}`, true]);
    await m.pasar(14000);
    m.ultima().fin(i % 2 ? 'no-speech' : undefined);
    await m.pasar(1000);
    assert.equal(m.d.encendido(), true, `sigue a los ${i * 15} segundos`);
  }
  assert.deepEqual(m.dicho, Array.from({ length: 60 }, (_, i) => `frase ${i * 4}`));
  assert.deepEqual(m.avisos, []);
});
test('dictado: tres minutos en silencio lo apagan y lo dicen', async (t) => {
  const m = montarDictado(t);
  m.d.empezar();
  m.ultima().oir(['algo', true]);
  for (let i = 0; i < 11; i++) { await m.pasar(15000); m.ultima().fin('no-speech'); await m.pasar(1000); }
  assert.equal(m.d.encendido(), true);
  await m.pasar(20000);
  assert.equal(m.d.encendido(), false);
  assert.deepEqual(m.avisos, [AVISOS.silencio]);
  assert.equal(m.sesiones.filter((s) => s.vivo).length, 0);
});
test('dictado: cada frase una vez, aunque el navegador reenvíe la lista completa', (t) => {
  const m = montarDictado(t);
  m.d.empezar();
  const s = m.ultima();
  s.oir(['ho', false]); s.oir(['hola', true]); s.oir(['hola', true], ['qué', false]); s.oir(['hola', true], ['qué tal', false]);
  s.oir(['hola', true], ['qué tal', true]);
  assert.deepEqual(m.dicho, ['hola', 'qué tal']);
  s.oir(['hola', true], ['qué tal', true], ['a medias', false]);
  s.fin('network');
  assert.deepEqual(m.dicho, ['hola', 'qué tal', 'a medias'], 'lo que iba a medias al cortarse');
  s.oir(['hola', true], ['qué tal', true], ['a medias sí', true]);
  assert.equal(m.dicho.length, 3, 'lo que llega de una sesión cerrada no se repite');
});
test('dictado: el «sin permiso» de un reconocedor ocupado no se confunde con un permiso negado', async (t) => {
  const m = montarDictado(t, { permiso: async () => 'granted' });
  m.abre = false;
  m.d.empezar();
  m.ultima().fin('not-allowed');
  await m.pasar(300);
  assert.equal(m.sesiones.length, 2, 'el permiso está dado: se repite');
  m.abre = true;
  m.ultima().onaudiostart();
  m.ultima().fin('not-allowed');
  await m.pasar(1000);
  assert.equal(m.sesiones.length, 3);
  const n = montarDictado({ mock: { timers: { enable() {} } } }, { permiso: async () => 'denied' });
  n.abre = false;
  n.d.empezar();
  n.ultima().fin('not-allowed');
  for (let i = 0; i < 6; i++) await null;
  assert.deepEqual([n.d.encendido(), n.avisos, n.sesiones.length], [false, [AVISOS.permiso], 1]);
});
test('dictado: si el micrófono no abre nunca, no se queda esperando', async (t) => {
  const m = montarDictado(t, { permiso: async () => 'granted' });
  m.abre = false;
  m.d.empezar();
  for (let i = 0; i < 60; i++) await m.pasar(500);
  assert.deepEqual([m.d.encendido(), m.avisos], [false, [AVISOS.microfono]], 'en medio minuto ya se sabe');
  assert.equal(m.sesiones.filter((s) => s.vivo).length, 0);
});
test('dictado: mientras Chrome pregunta por el permiso se espera sin cancelar', async (t) => {
  let permiso = 'prompt';
  const m = montarDictado(t, { permiso: async () => permiso });
  m.abre = false;
  m.d.empezar();
  for (let i = 0; i < 6; i++) await m.pasar(8000);
  assert.deepEqual([m.sesiones.length, m.ultima().vivo], [1, true]);
  permiso = 'granted';
  m.ultima().onaudiostart();
  m.ultima().oir(['ya', true]);
  assert.deepEqual([m.dicho, m.estados.at(-1)], [['ya'], 'escuchando']);
});
test('dictado: detener espera la última frase, y si no llega usa lo que se oyó', async (t) => {
  const m = montarDictado(t);
  m.d.empezar();
  m.noResponde = true;
  m.ultima().oir(['la última idea', false]);
  let listo = false;
  m.d.detener().then(() => { listo = true; });
  await m.pasar(1000);
  assert.equal(listo, false);
  await m.pasar(1600);
  assert.deepEqual([listo, m.dicho, m.estados.at(-1)], [true, ['la última idea'], 'apagado']);
  await m.d.detener(); // detener lo que ya está detenido no espera nada
  m.d.empezar();
  assert.equal(m.d.encendido(), true, 'y se puede volver a empezar');
});
