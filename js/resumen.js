// Resumen del domingo y notas viejas que reaparecen. Solo cuentas, sin IA.
import { clave, contar } from './etiquetas.js';
import { REFLEXION, esReflexion, porVolver } from './notas.js';
import { claveDia, haceUnMes, inicioDia, inicioSemana, sumarDias } from './fechas.js';

/** Todo lo que muestra la pantalla del domingo para la semana que contiene `ref`. */
export function resumenSemana(notas, ref) {
  const inicio = inicioSemana(ref);
  const fin = sumarDias(inicio, 7);
  const semana = notas.filter((n) => n.creada >= inicio && n.creada < fin)
    .sort((a, b) => a.creada - b.creada);
  const conteo = contar(semana);
  const porDia = Array.from({ length: 7 }, (_, i) => {
    const dia = claveDia(sumarDias(inicio, i));
    return { dia, total: semana.filter((n) => claveDia(n.creada) === dia).length };
  });
  return {
    inicio,
    fin,
    total: semana.length,
    // #reflexion dice qué es la nota, no de qué habla: no cuenta como lo que más se repite.
    conteo: conteo.filter((c) => c.clave !== REFLEXION),
    porDia,
    // Una nota con dos etiquetas sale en los dos grupos.
    grupos: conteo.map((c) => ({
      ...c, notas: semana.filter((n) => n.etiquetas.some((e) => clave(e) === c.clave)),
    })),
    fotos: semana.flatMap((nota) => nota.adjuntos.filter((a) => a.tipo === 'imagen').map((foto) => ({ nota, foto }))),
    sinEtiqueta: semana.filter((n) => !n.etiquetas.length),
    // Solo las reflexiones quedan abiertas: las simples notas no esperan nada.
    reflexiones: semana.filter(esReflexion).length,
    abiertas: semana.filter((n) => esReflexion(n) && n.estado === 'abierta'),
    abiertasAntes: notas.filter((n) => esReflexion(n) && n.estado === 'abierta' && n.creada < inicio).length,
  };
}

// Entre las reflexiones, se prefieren las que se pueden releer solas y siguen sin resolver.
const POCO_RELEIBLES = ['compras', 'dato', 'enlace', 'gym', 'borrador'];

/** Reflexiones de hace más de un mes; si las hay, solo las que valen una relectura. */
export function candidatas(notas, ahora) {
  const limite = haceUnMes(ahora);
  const viejas = notas.filter((n) => esReflexion(n) && n.creada < limite);
  const buenas = viejas.filter((n) => {
    const sinEnlaces = n.texto.replace(/https?:\/\/\S+/g, '').trim();
    const foto = n.adjuntos.some((a) => a.tipo === 'imagen');
    return (sinEnlaces.length >= 60 || foto) && !n.etiquetas.some((e) => POCO_RELEIBLES.includes(clave(e)));
  });
  const sinResolver = buenas.filter((n) => n.estado !== 'resuelta');
  if (sinResolver.length) return sinResolver;
  return buenas.length ? buenas : viejas;
}

/** Una reflexión vieja al azar, distinta de la que ya se está viendo. */
export function notaVieja(notas, ahora, { evitar = null, azar = Math.random } = {}) {
  const todas = candidatas(notas, ahora);
  const otras = todas.filter((n) => n.id !== evitar);
  const lista = otras.length ? otras : todas;
  return lista.length ? lista[Math.floor(azar() * lista.length)] : null;
}

/** La nota que reaparece hoy: primero, si existe, una de esta misma fecha en otro año. */
export function reencuentro(notas, ahora, azar = Math.random) {
  const hoy = claveDia(ahora);
  const aniversario = candidatas(notas, ahora).filter((n) => {
    const dia = claveDia(n.creada);
    return dia.slice(5) === hoy.slice(5) && dia !== hoy;
  });
  return aniversario.length
    ? aniversario[Math.floor(azar() * aniversario.length)]
    : notaVieja(notas, ahora, { azar });
}

/** Notas que hoy deben estar a la vista: las de hoy y las de días en que no se abrió la app. */
export const vuelvenHoy = (notas, ahora) => notas
  .filter((n) => porVolver(n) && n.vuelve <= claveDia(ahora))
  .sort((a, b) => a.vuelve.localeCompare(b.vuelve) || a.creada - b.creada);

/** Lo último que se anotó con una etiqueta (los pesos de #gym, la idea de #spinoza). */
export function ultimaCon(notas, etiqueta) {
  const k = clave(etiqueta);
  let ultima = null;
  for (const n of notas) {
    if ((!ultima || n.creada > ultima.creada) && n.etiquetas.some((e) => clave(e) === k)) ultima = n;
  }
  return ultima;
}

/**
 * Cuántas notas se perderían hoy sin una copia nueva; 0 si no vale la pena avisar.
 * Primera copia desde 10 notas; después, cada semana si cambiaron al menos 5.
 */
export function sinCopia(notas, ultima, ahora) {
  // Lo importado conserva su fecha antigua, así que sin copia previa cuenta todo.
  const cambiadas = ultima ? notas.filter((n) => n.modificada > ultima).length : notas.length;
  if (!ultima) return cambiadas >= 10 ? cambiadas : 0;
  return cambiadas >= 5 && diasDesde(ultima, ahora) >= 7 ? cambiadas : 0;
}

export const diasDesde = (ts, ahora) => Math.round((inicioDia(ahora) - inicioDia(ts)) / 86400000);
