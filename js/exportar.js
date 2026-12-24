// Exportación a JSON y Markdown, y restauración de copias.
import { clave, contar, extraer } from './etiquetas.js';
import { claveDia, hora } from './fechas.js';
import { ESTADOS } from './notas.js';

export function aJSON(notas, ahora = new Date()) {
  return JSON.stringify({ app: 'cuaderno', version: 1, exportado: ahora.toISOString(), notas }, null, 2);
}

/** Valida una copia. Rechaza el archivo entero si no es de Cuaderno. */
export function leerJSON(texto) {
  let datos;
  try { datos = JSON.parse(texto); } catch { throw new Error('El archivo no es un JSON válido.'); }
  if (datos?.app !== 'cuaderno' || !Array.isArray(datos.notas)) {
    throw new Error('Este archivo no es una copia de Cuaderno.');
  }
  const numero = (x) => Number.isFinite(x) && Math.abs(x) <= 8.64e15;
  const validas = datos.notas.filter((n) => n && typeof n.id === 'string' && n.id
    && typeof n.texto === 'string' && n.texto.trim() && numero(n.creada));
  return {
    danadas: datos.notas.length - validas.length,
    notas: validas.map((n) => ({
      id: n.id,
      texto: n.texto,
      etiquetas: extraer(n.texto),
      estado: Object.hasOwn(ESTADOS, n.estado) ? n.estado : 'abierta',
      creada: n.creada,
      modificada: numero(n.modificada) ? n.modificada : n.creada,
      origen: typeof n.origen === 'string' ? n.origen : 'app',
      continua: typeof n.continua === 'string' ? n.continua : null,
      borrada: numero(n.borrada) ? n.borrada : null,
    })),
  };
}

/** Notas de la copia que hay que escribir: las nuevas y las editadas después. */
export function porFusionar(existentes, entrantes) {
  const actuales = new Map(existentes.map((n) => [n.id, n]));
  return entrantes.filter((n) => !actuales.has(n.id) || n.modificada > actuales.get(n.id).modificada);
}

/** Nombre de archivo válido en Windows, Android y Obsidian. */
export function nombreArchivo(etiqueta) {
  const n = etiqueta.replace(/[\\/:*?"<>|#^[\]]/g, '-');
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(n) ? `${n}_` : n;
}

const idBloque = (n) => `n-${n.id.replace(/[^a-zA-Z0-9-]/g, '')}`;

function notaEnMarkdown(n, archivoDe) {
  const lineas = [`## ${claveDia(n.creada)} ${hora(n.creada)}`, '', `**Estado:** ${ESTADOS[n.estado]}`];
  if (n.continua && archivoDe.has(n.continua)) {
    const o = archivoDe.get(n.continua);
    lineas.push(`**Continúa:** [[${o.archivo}#^${o.bloque}|una idea del ${o.dia}]]`);
  }
  // El identificador de bloque va separado por líneas en blanco, como pide Obsidian.
  return [...lineas, '', n.texto, '', `^${idBloque(n)}`, ''].join('\n');
}

/** Un archivo .md por etiqueta, más «sin-etiqueta.md» y un índice. */
export function aMarkdown(notas) {
  const orden = [...notas].sort((a, b) => a.creada - b.creada);
  const usados = new Set(['sin-etiqueta', 'indice']);
  const grupos = contar(orden).map((c) => {
    let archivo = nombreArchivo(c.etiqueta);
    while (usados.has(archivo.toLowerCase())) archivo += '-2';
    usados.add(archivo.toLowerCase());
    return { ...c, archivo, notas: orden.filter((n) => n.etiquetas.some((e) => clave(e) === c.clave)) };
  });
  const sueltas = orden.filter((n) => !n.etiquetas.length);
  if (sueltas.length) grupos.push({ archivo: 'sin-etiqueta', etiqueta: '', total: sueltas.length, notas: sueltas });

  const archivoDe = new Map();
  for (const g of grupos) {
    for (const n of g.notas) {
      if (!archivoDe.has(n.id)) {
        archivoDe.set(n.id, { archivo: g.archivo, bloque: idBloque(n), dia: claveDia(n.creada) });
      }
    }
  }
  const archivos = grupos.map((g) => ({
    nombre: `Cuaderno/${g.archivo}.md`,
    contenido: [
      '---', ...(g.etiqueta ? ['tags:', `  - "${g.etiqueta}"`] : []), `notas: ${g.total}`, 'origen: Cuaderno', '---', '',
      `# ${g.etiqueta || 'Sin etiqueta'}`, '',
      ...g.notas.map((n) => notaEnMarkdown(n, archivoDe)),
    ].join('\n'),
  }));
  archivos.push({
    nombre: 'Cuaderno/indice.md',
    contenido: ['# Cuaderno', '', ...grupos.map((g) => `- [[${g.archivo}]]: ${g.total}`), ''].join('\n'),
  });
  return archivos;
}

/**
 * Un archivo por día con líneas «- 07:40 texto #gym», para dejar en la carpeta Diario
 * de la bóveda. El nombre lleva «cuaderno» para no pisar una nota diaria existente.
 */
export function aDiario(notas) {
  const dias = new Map();
  for (const n of [...notas].sort((a, b) => a.creada - b.creada)) {
    const d = claveDia(n.creada);
    dias.set(d, [...(dias.get(d) ?? []), `- ${hora(n.creada)} ${n.texto.replace(/\n/g, '\n  ')}`]);
  }
  return [...dias].map(([d, lineas]) => ({
    nombre: `Diario/Cuaderno/${d} cuaderno.md`, contenido: `${lineas.join('\n')}\n`,
  }));
}
