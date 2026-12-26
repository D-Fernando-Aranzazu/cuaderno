// Cuánto tarda la lista de Notas, con la CPU frenada 4 veces para parecerse a un celular.
//   node pruebas/navegador/medir.mjs 300                          → esta versión
//   CUADERNO=/ruta/a/otra node pruebas/navegador/medir.mjs 3000   → otra, para comparar
// Se mide del toque a la pantalla ya pintada con el cambio. Sirve igual para la 2.3.0.
import { abrirChrome, esperar, sembrar } from './arnes.mjs';
import { inventar } from './inventadas.mjs';

const mediana = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];

/** Deja la lista abierta con `filas` notas dibujadas y mide cada cosa varias veces. */
export async function medir({ cuantas, sitio, puerto, filas = Math.min(cuantas, 1000), veces = 7 }) {
  const c = await abrirChrome({ puerto, sitio });
  try {
    const LISTO = "document.body.dataset.listo || document.querySelectorAll('#sugerencias button').length > 5";
    const v = await c.ventana({ lentitud: 4 });
    await v.abrir('', LISTO);
    await v.js(sembrar(inventar(cuantas, { reflexiones: 1 }))); // todas con estado: la misma carga en las dos versiones
    await v.abrir('', LISTO);
    await v.ir('#/notas');
    await v.hasta("document.querySelectorAll('.nota').length > 20", 'la lista', 15000);
    for (let i = 0; i < 80 && await v.js("document.querySelectorAll('.nota').length") < filas - 1; i++) { await v.js('scrollTo(0, 1e7)'); await esperar(120); }
    await v.js(`(() => {
      window.pintado = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)));
      window.cuando = async (f) => { while (!f()) await new Promise(r => setTimeout(r, 1)); };
      // En la 2.3.0 el círculo cambia al siguiente estado; en la nueva abre un menú y se elige.
      window.cambiarEstado = async (n) => {
        const li = document.querySelectorAll('.nota')[n]; const b = li.querySelector('.punto'); const antes = li.querySelector('.marca').className;
        let t = performance.now(); b.click();
        const m = document.querySelector('.menu-corto'); if (m) { t = performance.now(); [...m.querySelectorAll('button')].find(x => x.getAttribute('aria-checked') === 'false').click(); }
        await cuando(() => document.querySelectorAll('.nota')[n]?.querySelector('.marca').className !== antes); await pintado();
        return performance.now() - t;
      };
      window.buscar = async (q) => { const b = document.getElementById('buscar'); const t = performance.now(); b.value = q; b.dispatchEvent(new Event('input')); await pintado(); return performance.now() - t; };
    })()`);
    const dibujadas = await v.js("document.querySelectorAll('.nota').length");
    const estado = [];
    for (let i = 0; i < veces; i++) { estado.push(await v.js(`cambiarEstado(${10 + i * 3})`)); await esperar(120); }
    const busqueda = [];
    for (const q of ['m', 'mi', 'mie', 'miedo', 'miedo 1', '']) { busqueda.push(await v.js(`buscar('${q}')`)); await esperar(60); }
    return { cuantas, dibujadas, estado: Math.round(mediana(estado)), peor: Math.round(Math.max(...estado)), tecla: Math.round(mediana(busqueda)) };
  } finally { await c.terminar(); }
}

if (process.argv[1].endsWith('medir.mjs')) {
  const r = await medir({ cuantas: Number(process.argv[2] ?? 300), sitio: process.env.CUADERNO, puerto: Number(process.env.PUERTO_APP ?? 8760) });
  console.log(`${r.cuantas} notas, ${r.dibujadas} filas dibujadas: cambiar un estado ${r.estado} ms (peor ${r.peor}); cada tecla al buscar ${r.tecla} ms`);
  process.exit(0);
}
