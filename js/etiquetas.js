// Etiquetas escritas dentro del texto: «#spinoza #mesa».

// Una etiqueta no puede ir pegada a una palabra ni a otra almohadilla.
const ETIQUETA = /(?<![\p{L}\p{N}_/#&-])#([\p{L}\p{M}\p{N}_/-]+)/gu;
const ENLACE = /https?:\/\/\S+/gi;

/** Quita tildes y mayúsculas. Sirve para buscar: «reflexion» encuentra «Reflexión». */
export const plano = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Identidad de una etiqueta: #Reflexión y #reflexion son la misma; #año y #ano, no. */
export function clave(etiqueta) {
  return etiqueta.normalize('NFC').toLowerCase()
    .replace(/ñ/g, '\u0001').normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0001/g, 'ñ');
}

/** Devuelve las etiquetas de un texto, sin repetir y en orden de aparición. */
export function extraer(texto) {
  // Los enlaces se tapan para no confundir «pagina.com/?x=#parte» con una etiqueta.
  const limpio = texto.normalize('NFC').replace(ENLACE, (u) => ' '.repeat(u.length));
  const vistas = new Map();
  for (const [, cruda] of limpio.matchAll(ETIQUETA)) {
    const e = cruda.replace(/[-/]+$/, '').replace(/^[-/]+/, '').toLowerCase();
    // Igual que Obsidian: «#1» no es etiqueta, necesita al menos una letra.
    if (/\p{L}/u.test(e) && !vistas.has(clave(e))) vistas.set(clave(e), e);
  }
  return [...vistas.values()];
}

/** ¿La nota tiene esta etiqueta? «#libro» también encuentra «#libro/etica». */
export function tiene(nota, etiqueta) {
  const k = clave(etiqueta);
  return nota.etiquetas.some((e) => clave(e) === k || clave(e).startsWith(k + '/'));
}

/** Cuenta etiquetas de mayor a menor. Muestra la forma que más se ha escrito. */
export function contar(notas) {
  const grupos = new Map();
  for (const nota of notas) {
    for (const e of nota.etiquetas) {
      const k = clave(e);
      if (!grupos.has(k)) grupos.set(k, { clave: k, total: 0, formas: new Map() });
      const g = grupos.get(k);
      g.total += 1;
      g.formas.set(e, (g.formas.get(e) ?? 0) + 1);
    }
  }
  return [...grupos.values()]
    .map(({ clave: k, total, formas }) => ({
      clave: k, total, etiqueta: [...formas].sort((a, b) => b[1] - a[1])[0][0],
    }))
    .sort((a, b) => b.total - a.total || a.clave.localeCompare(b.clave, 'es'));
}

/** Si el cursor está escribiendo una etiqueta, devuelve lo que lleva y dónde empieza. */
export function enCurso(texto, cursor) {
  const m = /(?<![\p{L}\p{N}_/#&-])#([\p{L}\p{M}\p{N}_/-]*)$/u.exec(texto.slice(0, cursor));
  return m ? { inicio: m.index, parcial: m[1] } : null;
}

/** Etiquetas conocidas que empiezan por lo escrito y, después, las que lo contienen. */
export function sugerir(parcial, conocidas, max = 8) {
  const p = clave(parcial);
  const empiezan = conocidas.filter((c) => c.clave.startsWith(p) && c.clave !== p);
  const contienen = p ? conocidas.filter((c) => !c.clave.startsWith(p) && c.clave.includes(p)) : [];
  return [...empiezan, ...contienen].slice(0, max);
}
