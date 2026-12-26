// Lo que une unas notas con otras. Dos clases de lazo:
// - El hilo: una nota nace de otra (`continua`), y esa de otra. Tiene un orden.
// - Las conexiones: notas que hablan de lo mismo, sin que una siga a la otra (`conexiones`).
// Una nota que ya no existe o está en la papelera nunca rompe nada: el hilo pasa por ella
// y sigue, y la conexión simplemente no se muestra.
import { extraer } from './etiquetas.js';
import { conEtiquetas, esReflexion, porVolver } from './notas.js';

/** Índice de los lazos entre estas notas (todas, también las de la papelera). */
export function tejer(notas) {
  const por = new Map(notas.map((n) => [n.id, n]));
  const hijas = new Map(); // id -> notas que nacen de ella, en orden
  const vecinas = new Map(); // id -> ids conectados. Basta con que lo diga una de las dos.
  const unir = (a, b) => { if (!vecinas.has(a)) vecinas.set(a, new Set()); vecinas.get(a).add(b); };
  for (const n of notas) {
    if (n.continua) { if (!hijas.has(n.continua)) hijas.set(n.continua, []); hijas.get(n.continua).push(n); }
    for (const otra of n.conexiones ?? []) if (otra !== n.id && por.has(otra)) { unir(n.id, otra); unir(otra, n.id); }
  }
  hijas.forEach((lista) => lista.sort((a, b) => a.creada - b.creada));
  const viva = (n) => n && !n.borrada;
  const hilos = new Map(); // primera del hilo -> notas en orden

  /** El hilo completo de una nota, desde su origen y en orden. Vacío si no continúa nada ni la siguen. */
  function hilo(id) {
    let primera = id;
    const subidas = new Set([id]);
    // Se sube hasta el origen. Si falta una nota del medio, sus continuaciones siguen juntas.
    while (por.get(primera)?.continua && !subidas.has(por.get(primera).continua)) { primera = por.get(primera).continua; subidas.add(primera); }
    if (!hilos.has(primera)) {
      const vistas = new Set();
      const orden = [];
      const pila = [primera];
      while (pila.length) {
        const actual = pila.pop();
        if (vistas.has(actual)) continue;
        vistas.add(actual);
        if (viva(por.get(actual))) orden.push(por.get(actual));
        pila.push(...(hijas.get(actual) ?? []).map((h) => h.id).reverse());
      }
      hilos.set(primera, orden);
    }
    const orden = hilos.get(primera);
    return orden.some((n) => n.id !== id) ? orden : [];
  }
  const conectadas = (id) => [...(vecinas.get(id) ?? [])].map((x) => por.get(x)).filter(viva).sort((a, b) => a.creada - b.creada);
  /** Todas las que van con una nota, sin contarla. */
  const juntas = (id) => new Set([...hilo(id), ...conectadas(id)].map((n) => n.id).filter((x) => x !== id));
  return { hilo, conectadas, juntas };
}

/**
 * Al unir una copia puede quedar una pareja a medias: una nota nueva dice estar conectada con
 * otra que aquí no lo sabía. Entrega `cambios` con esas otras ya completas. No cuentan como editadas.
 */
export function completarParejas(existentes, cambios) {
  const por = new Map([...existentes, ...cambios].map((n) => [n.id, n]));
  const tocadas = new Map(cambios.map((n) => [n.id, n]));
  for (const n of cambios) {
    for (const id of n.conexiones ?? []) {
      const otra = tocadas.get(id) ?? por.get(id);
      if (otra && id !== n.id && !(otra.conexiones ?? []).includes(n.id)) tocadas.set(id, { ...otra, conexiones: [...(otra.conexiones ?? []), n.id] });
    }
  }
  return [...tocadas.values()];
}

const COLA = /(?:(?:^|\s+)#(?=[^\s#]*\p{L})[\p{L}\p{M}\p{N}_/-]+)+\s*$/u;

/** Varios textos en uno, separados por una línea en blanco. Las etiquetas del final de cada uno van juntas al final. */
export function unirTextos(textos) {
  const cuerpos = [];
  const etiquetas = [];
  for (const t of textos) {
    const cola = COLA.exec(t)?.[0] ?? '';
    etiquetas.push(...extraer(cola));
    const cuerpo = t.slice(0, t.length - cola.length).trimEnd();
    if (cuerpo.trim()) cuerpos.push(cuerpo);
  }
  return conEtiquetas(cuerpos.join('\n\n'), etiquetas);
}

/**
 * Los campos de la nota que resulta de unir varias, dadas de la más vieja a la más nueva. Queda
 * la primera con todo: textos, fotos y audios, etiquetas y lazos. Si alguna estaba para retomar, lo está.
 */
export function fundir(notas) {
  const ids = new Set(notas.map((n) => n.id));
  const estados = notas.filter(esReflexion).map((n) => n.estado);
  const vuelve = notas.filter(porVolver).map((n) => n.vuelve).sort()[0] ?? null;
  let estado = ['retomar', 'abierta', 'resuelta'].find((e) => estados.includes(e)) ?? notas[0].estado;
  if (vuelve && estado === 'resuelta') estado = 'retomar';
  return {
    texto: unirTextos(notas.map((n) => n.texto)),
    adjuntos: [...new Map(notas.flatMap((n) => n.adjuntos).map((a) => [a.id, a])).values()],
    estado,
    vuelve,
    fijada: notas.some((n) => n.fijada),
    continua: notas.map((n) => n.continua).find((x) => x && !ids.has(x)) ?? null,
    conexiones: [...new Set(notas.flatMap((n) => n.conexiones ?? []))].filter((x) => !ids.has(x)),
  };
}

/** Lo que apuntaba a una nota que se unió a otra pasa a apuntar a la que queda. */
export function relevar(n, idas, queda) {
  const conexiones = n.conexiones ?? [];
  return {
    ...(idas.has(n.continua) ? { continua: queda } : {}),
    ...(conexiones.some((x) => idas.has(x)) ? { conexiones: [...new Set(conexiones.map((x) => (idas.has(x) ? queda : x)))] } : {}),
  };
}
