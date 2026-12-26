// Exportación a JSON y Markdown, y restauración de copias.
import { clave, contar, extraer } from './etiquetas.js';
import { claveDia, desdeClave, hora } from './fechas.js';
import { ESTADOS, esReflexion, porVolver } from './notas.js';
import { tejer } from './lazos.js';
import { leerTarea } from './tareas.js';

export function aJSON(notas, ahora = new Date(), extra = {}) {
  return JSON.stringify({ app: 'cuaderno', version: 2, exportado: ahora.toISOString(), ...extra, notas }, null, 2);
}

const EXTENSIONES = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif',
  'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/aac': 'aac', 'audio/wav': 'wav',
};
/** Nombre de una foto o audio dentro de las copias y de la bóveda. */
export const nombreAdjunto = (a) => `cuaderno-${a.id}.${EXTENSIONES[a.mime] ?? 'bin'}`;

/** Solo deja pasar adjuntos con la forma esperada. */
function leerAdjuntos(lista) {
  const medida = (x) => (Number.isFinite(x) && x > 0 ? x : undefined);
  return (Array.isArray(lista) ? lista : [])
    .filter((a) => a && /^[\w-]{1,80}$/.test(a.id) && ['imagen', 'audio'].includes(a.tipo) && Object.hasOwn(EXTENSIONES, a.mime))
    .map((a) => JSON.parse(JSON.stringify({
      id: a.id, tipo: a.tipo, mime: a.mime, ancho: medida(a.ancho), alto: medida(a.alto), duracion: medida(a.duracion),
    })));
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
    && typeof n.texto === 'string' && (n.texto.trim() || leerAdjuntos(n.adjuntos).length) && numero(n.creada));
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
      adjuntos: leerAdjuntos(n.adjuntos),
      fijada: n.fijada === true,
      continua: typeof n.continua === 'string' ? n.continua : null,
      vuelve: typeof n.vuelve === 'string' && desdeClave(n.vuelve) !== null ? n.vuelve : null,
      // Una copia de antes de la 3.1 no las trae: eso es distinto de no tener ninguna.
      ...(Array.isArray(n.conexiones) ? { conexiones: [...new Set(n.conexiones)].filter((x) => typeof x === 'string' && x && x !== n.id) } : {}),
      borrada: numero(n.borrada) ? n.borrada : null,
    })),
  };
}

/**
 * Notas de la copia que hay que escribir: las nuevas y las editadas después. Cuando gana la de
 * aquí pero nunca tuvo conexiones, recibe las de la copia y nada más.
 */
export function porFusionar(existentes, entrantes) {
  const actuales = new Map(existentes.map((n) => [n.id, n]));
  return entrantes.flatMap((n) => {
    const aqui = actuales.get(n.id);
    if (!aqui) return [n];
    if (n.modificada > aqui.modificada) return [n.conexiones || !aqui.conexiones ? n : { ...n, conexiones: aqui.conexiones }];
    return !aqui.conexiones && n.conexiones?.length ? [{ ...aqui, conexiones: n.conexiones }] : [];
  });
}

/** Notas de la copia que se quedan como están aquí porque la de aquí se editó más tarde. */
export function masNuevasAqui(existentes, entrantes) {
  const actuales = new Map(existentes.map((n) => [n.id, n]));
  return entrantes.filter((n) => {
    const a = actuales.get(n.id);
    return a && a.modificada > n.modificada && ['texto', 'estado', 'borrada'].some((k) => a[k] !== n[k]);
  });
}

/** Nombre de archivo válido en Windows, Android y Obsidian. */
export function nombreArchivo(etiqueta) {
  const n = etiqueta.replace(/[\\/:*?"<>|#^[\]]/g, '-');
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(n) ? `${n}_` : n;
}

const enlaceObsidian = (o) => `[[${o.archivo}#^${o.bloque}|una idea del ${o.dia}]]`;
const idBloque = (n) => `n-${n.id.replace(/[^a-zA-Z0-9-]/g, '')}`;

function notaEnMarkdown(n, archivoDe, lazos) {
  const lineas = esReflexion(n) ? [`**Estado:** ${ESTADOS[n.estado]}`] : [];
  if (porVolver(n)) lineas.push(`**Vuelve:** ${n.vuelve}`);
  if (n.continua && archivoDe.has(n.continua)) {
    const o = archivoDe.get(n.continua);
    lineas.push(`**Continúa:** ${enlaceObsidian(o)}`);
  }
  const conectadas = lazos.conectadas(n.id).map((x) => archivoDe.get(x.id)).filter(Boolean);
  if (conectadas.length) lineas.push(`**Conectada con:** ${conectadas.map(enlaceObsidian).join(', ')}`);
  // El identificador de bloque va separado por líneas en blanco, como pide Obsidian.
  return [`## ${claveDia(n.creada)} ${hora(n.creada)}`, '', ...lineas, ...(lineas.length ? [''] : []), ...(n.texto ? [n.texto, ''] : []), ...n.adjuntos.flatMap((a) => [`![[${nombreAdjunto(a)}]]`, '']), `^${idBloque(n)}`, ''].join('\n');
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
  const lazos = tejer(notas);
  const archivos = grupos.map((g) => ({
    nombre: `Cuaderno/${g.archivo}.md`,
    contenido: [
      '---', ...(g.etiqueta ? ['tags:', `  - "${g.etiqueta}"`] : []), `notas: ${g.total}`, 'origen: Cuaderno', '---', '',
      `# ${g.etiqueta || 'Sin etiqueta'}`, '',
      ...g.notas.map((n) => notaEnMarkdown(n, archivoDe, lazos)),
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
    const cuerpo = [...(n.texto ? n.texto.split('\n') : []), ...n.adjuntos.map((a) => `![[${nombreAdjunto(a)}]]`)];
    // Una tarea debe empezar su propia línea para que Obsidian la reconozca.
    const separar = leerTarea(cuerpo[0]) ? '\n  ' : ' ';
    dias.set(d, [...(dias.get(d) ?? []), `- ${hora(n.creada)}${separar}${cuerpo.join('\n  ')}`]);
  }
  return [...dias].map(([d, lineas]) => ({
    nombre: `Diario/Cuaderno/${d} cuaderno.md`, contenido: `${lineas.join('\n')}\n`,
  }));
}
