// Pendientes dentro de una nota: «- [ ] cosa» y «- [x] cosa», igual que en Obsidian.
const TAREA = /^(\s*[-*] \[)([ xX])(\] )(.*)$/;

export function leerTarea(linea) {
  const m = TAREA.exec(linea);
  return m ? { hecha: m[2] !== ' ', texto: m[4] } : null;
}

/** ¿Queda algo por marcar en este texto? */
export const tienePendientes = (texto) => texto.split('\n').some((l) => leerTarea(l)?.hecha === false);

/** El mismo texto con todo por hacer: para repetir una lista. */
export const desmarcar = (texto) => texto.split('\n').map((l) => l.replace(TAREA, '$1 $3$4')).join('\n');

/** El texto sin los corchetes, para mostrarlo en breve. */
export const sinCasillas = (texto) => texto.split('\n').map((l) => leerTarea(l)?.texto ?? l).join('\n');

/** Marca o desmarca la tarea de la línea dada. */
export function alternarTarea(texto, numero) {
  return texto.split('\n').map((l, i) =>
    (i === numero ? l.replace(TAREA, (_, a, marca, b, resto) => a + (marca === ' ' ? 'x' : ' ') + b + resto) : l)).join('\n');
}

/** Convierte la línea del cursor en tarea. Devuelve el texto y el cursor nuevos. */
export function ponerTarea(texto, cursor) {
  const inicio = texto.lastIndexOf('\n', cursor - 1) + 1;
  const linea = texto.slice(inicio).split('\n')[0];
  if (leerTarea(linea) || linea === '- [ ] ') return { texto, cursor };
  return { texto: `${texto.slice(0, inicio)}- [ ] ${texto.slice(inicio)}`, cursor: cursor + 6 };
}

/** Tras un salto de línea: sigue la lista, o la termina si la tarea quedó vacía. */
export function seguirLista(texto, cursor) {
  if (texto[cursor - 1] !== '\n') return null;
  const inicio = texto.lastIndexOf('\n', cursor - 2) + 1;
  const previa = leerTarea(texto.slice(inicio, cursor - 1));
  if (!previa) return null;
  if (!previa.texto.trim()) return { texto: texto.slice(0, inicio) + texto.slice(cursor), cursor: inicio };
  return { texto: `${texto.slice(0, cursor)}- [ ] ${texto.slice(cursor)}`, cursor: cursor + 6 };
}
