// Etiquetas escritas dentro del texto: «#spinoza #mesa».

// Una etiqueta no puede ir pegada a una palabra ni a otra almohadilla.
const ETIQUETA = /(?<![\p{L}\p{N}_/#&-])#([\p{L}\p{M}\p{N}_/-]+)/gu;
const ENLACE = /https?:\/\/\S+/gi;

/** Quita tildes y mayúsculas. Sirve para buscar: «reflexion» encuentra «Reflexión». */
export const plano = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const claves = new Map(); // las etiquetas son pocas y se comparan miles de veces
/** Identidad de una etiqueta: #Reflexión y #reflexion son la misma; #año y #ano, no. */
export function clave(etiqueta) {
  let k = claves.get(etiqueta);
  if (k === undefined) {
    k = etiqueta.normalize('NFC').toLowerCase()
      .replace(/ñ/g, '\u0001').normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0001/g, 'ñ');
    if (claves.size > 5000) claves.clear();
    claves.set(etiqueta, k);
  }
  return k;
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

/**
 * Quita una etiqueta del texto. Si está en una fila de etiquetas, al comienzo o al final de la
 * línea, desaparece; si es una palabra de la frase («mi #reflexion de hoy»), solo pierde la
 * almohadilla. De «#reflexion/etica» queda «#etica». Una nota que solo decía la etiqueta conserva
 * la palabra, porque vacía se perdería, salvo que tenga fotos o audios (`puedeVaciar`).
 */
export function sinEtiqueta(texto, etiqueta, puedeVaciar = false) {
  const k = clave(etiqueta);
  const tapado = texto.replace(ENLACE, (u) => '\u0001'.repeat(u.length));
  const soloEtiquetas = (t) => !t.replace(ETIQUETA, '').replace(/[\s,.;]+/g, '');
  let salida = '';
  let pos = 0;
  for (const m of tapado.matchAll(ETIQUETA)) {
    const cruda = m[1].replace(/[-/]+$/, '');
    const propia = clave(cruda);
    if (propia !== k && !propia.startsWith(`${k}/`)) continue;
    const fin = m.index + 1 + cruda.length;
    const inicioLinea = tapado.lastIndexOf('\n', m.index - 1) + 1;
    const finLinea = tapado.indexOf('\n', fin) < 0 ? tapado.length : tapado.indexOf('\n', fin);
    const antes = tapado.slice(inicioLinea, m.index);
    const enFila = (soloEtiquetas(antes) || soloEtiquetas(tapado.slice(fin, finLinea))) && !/^\s*[-*] \[[ xX]\] $/.test(antes);
    const resto = propia === k ? '' : `#${cruda.slice(etiqueta.length + 1)}`;
    let desde = m.index;
    let hasta = fin;
    if (enFila && !resto) {
      if (!antes.trim() && !tapado.slice(fin, finLinea).trim()) { // la línea entera era la etiqueta
        desde = Math.max(0, inicioLinea - 1);
        hasta = inicioLinea ? finLinea : Math.min(finLinea + 1, texto.length);
      } else if (/[ \t]/.test(texto[desde - 1] ?? '')) desde -= 1; else if (/[ \t]/.test(texto[hasta] ?? '')) hasta += 1;
    }
    salida += texto.slice(pos, desde) + (resto || (enFila ? '' : cruda));
    pos = hasta;
  }
  const limpio = pos ? (salida + texto.slice(pos)).trimEnd() : texto;
  if (!pos || limpio.trim()) return limpio;
  return puedeVaciar ? '' : texto.replace(/#/g, '');
}

/** Cambia el nombre de una etiqueta donde esté. Si la nota ya tenía la nueva, no queda repetida. */
export function cambiarEtiqueta(texto, de, a) {
  const k = clave(de);
  const yaEsta = k !== clave(a) && extraer(texto).some((e) => clave(e) === clave(a));
  const tapado = texto.replace(ENLACE, (u) => '\u0001'.repeat(u.length));
  let salida = '';
  let pos = 0;
  for (const m of tapado.matchAll(ETIQUETA)) {
    const cruda = m[1].replace(/[-/]+$/, '');
    const propia = clave(cruda);
    if (!(propia === k && !yaEsta) && !propia.startsWith(`${k}/`)) continue;
    salida += `${texto.slice(pos, m.index)}#${a}`;
    pos = m.index + 1 + (propia === k ? cruda.length : de.length);
  }
  const cambiado = salida + texto.slice(pos);
  return yaEsta ? sinEtiqueta(cambiado, de) : cambiado;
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
