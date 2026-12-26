import test from 'node:test';
import assert from 'node:assert/strict';
import { contar, enCurso, extraer, sinEtiqueta, sugerir } from '../js/etiquetas.js';
import { cambiosListo, cambiosVuelta, conEtiquetas, crearNota, enBreve, esReflexion, porVolver, textoEnGrupo } from '../js/notas.js';
import { filtrar } from '../js/busqueda.js';
import { candidatas, notaVieja, reencuentro, resumenSemana, sinCopia, ultimaCon, vuelvenHoy } from '../js/resumen.js';
import { apariciones } from '../js/resaltar.js';
import { etiquetaDe, hablaDe, raiz, temas } from '../js/temas.js';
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
