// Marca en pantalla las palabras buscadas sin tocar el contenido de las notas
// (CSS Custom Highlight). Si el navegador no lo tiene, simplemente no se marcan.
import { plano } from './etiquetas.js';

const NOMBRE = 'busqueda';

/** Dónde aparece cada palabra, sin importar tildes: [[inicio, fin], …] en el texto original. */
export function apariciones(texto, palabras) {
  let liso = '';
  const origen = []; // por cada letra sin tilde, su posición en el texto real
  for (let i = 0; i < texto.length;) {
    const letra = String.fromCodePoint(texto.codePointAt(i));
    const p = plano(letra);
    for (let k = 0; k < p.length; k++) origen.push(i);
    liso += p;
    i += letra.length;
  }
  origen.push(texto.length);
  const salida = [];
  for (const p of palabras) {
    if (!p) continue;
    for (let i = liso.indexOf(p); i >= 0; i = liso.indexOf(p, i + p.length)) salida.push([origen[i], origen[i + p.length]]);
  }
  return salida;
}

export function quitarResaltado() { globalThis.CSS?.highlights?.delete(NOMBRE); }

export function resaltar(raiz, consulta) {
  quitarResaltado();
  const palabras = consulta.trim().split(/\s+/).filter((p) => p && !p.startsWith('#')).map(plano);
  if (!palabras.length || !globalThis.CSS?.highlights) return;
  const rangos = [];
  for (const cuerpo of raiz.querySelectorAll('.cuerpo')) {
    const camina = document.createTreeWalker(cuerpo, NodeFilter.SHOW_TEXT);
    let antes = 0;
    for (let nodo = camina.nextNode(); nodo; nodo = camina.nextNode()) {
      for (const [a, b] of apariciones(nodo.data, palabras)) {
        const r = new Range();
        r.setStart(nodo, a);
        r.setEnd(nodo, b);
        rangos.push(r);
        // Lo hallado no puede quedar escondido en la parte recortada de una nota larga.
        if (antes + a > 200) cuerpo.classList.remove('larga');
      }
      antes += nodo.data.length;
    }
  }
  if (rangos.length) CSS.highlights.set(NOMBRE, new Highlight(...rangos));
}
