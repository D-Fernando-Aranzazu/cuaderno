// IndexedDB con dos tiendas: «notas» y «archivos» (fotos y audios).
//
// Tres promesas de este archivo:
// 1. Una operación termina siempre: o quedó en el disco, o se sabe que no. Nunca se
//    queda esperando en silencio, aunque la conexión haya muerto o el disco esté ocupado.
// 2. Quien cambia una nota parte de lo que hay en el disco en ese instante, no de una
//    copia: dos cambios seguidos, o dos ventanas, no se borran el uno al otro.
// 3. El disco se suelta en cuanto se puede, para que una ventana que Android congela
//    no deje esperando a las demás.
const NOMBRE = 'cuaderno';
const VERSION = 2; // 1: notas. 2: se suma archivos; las notas no se tocan.

/** Milisegundos con la app despierta: el tiempo que Android la tuvo congelada no cuenta. */
export const LIMITES = { abrir: 5000, turno: 5000, leer: 8000, confirmar: 20000 };

/** tipo: «ocupado» (no llegó el turno) o «sin-respuesta» (se envió y no hay confirmación). */
export class ErrorDisco extends Error {
  constructor(tipo) {
    super(tipo === 'ocupado'
      ? 'El disco no respondió. Si tienes Cuaderno abierto en otra ventana o pestaña, ciérrala y vuelve a intentar.'
      : 'El celular no confirmó la operación. Cierra otras ventanas de Cuaderno y vuelve a intentar.');
    this.name = 'ErrorDisco';
    this.tipo = tipo;
  }
}

/** Avisa si pasan `ms` despiertos sin avances. Cuenta latidos y no la hora por si la app se congela. */
function vigilar(ms, alVencer) {
  const LATIDO = 250;
  const total = Math.ceil(ms / LATIDO);
  let quedan = total;
  const reloj = setInterval(() => { if (--quedan <= 0) { clearInterval(reloj); alVencer(); } }, LATIDO);
  return { parar: () => clearInterval(reloj), avanza: () => { quedan = total; } };
}

let conexion = null;
const soltar = (cual) => { if (conexion === cual) conexion = null; };

function abrir() {
  if (conexion) return conexion;
  const esta = new Promise((resolver, rechazar) => {
    const p = indexedDB.open(NOMBRE, VERSION);
    let vencida = false;
    const { parar } = vigilar(LIMITES.abrir, () => { vencida = true; rechazar(new ErrorDisco('ocupado')); });
    p.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) p.result.createObjectStore('notas', { keyPath: 'id' });
      if (e.oldVersion < 2) p.result.createObjectStore('archivos', { keyPath: 'id' });
    };
    p.onsuccess = () => {
      parar();
      const bd = p.result;
      if (vencida) { bd.close(); return; } // llegó tarde: ya se está usando otra
      // Si otra pestaña actualiza la base o el sistema la cierra, se vuelve a abrir.
      bd.onversionchange = () => { bd.close(); soltar(esta); };
      bd.onclose = () => soltar(esta);
      resolver(bd);
    };
    p.onerror = () => { parar(); rechazar(p.error); };
  });
  conexion = esta;
  esta.catch(() => soltar(esta));
  return esta;
}

/**
 * Una transacción completa. `accion({ tienda, avanza, enviar, turno, cancelar })` hace los pedidos y,
 * cuando ya no falta ninguno, llama a `enviar`: desde ahí el navegador termina solo, sin volver a
 * necesitar a esta página. `turno` se llama cuando el disco atendió el primer pedido.
 */
async function transaccion(tiendas, modo, accion) {
  const esta = abrir();
  const bd = await esta;
  return new Promise((resolver, rechazar) => {
    let t;
    // Una conexión puede morir sin avisar; se descubre aquí y se cambia por otra.
    try { t = bd.transaction(tiendas, modo, { durability: 'strict' }); } catch (e) { soltar(esta); rechazar(e); return; }
    let resultado = () => undefined;
    let motivo = null;
    let atendida = false;
    let enviada = false;
    let guardia;
    const terminar = (f, valor) => { guardia.parar(); f(valor); };
    const rendirse = (tipo) => { soltar(esta); bd.close(); terminar(rechazar, new ErrorDisco(tipo)); };
    // Antes de enviar, cancelar garantiza que no se escribió nada.
    const guardiaDeTurno = () => vigilar(LIMITES.turno, () => {
      motivo = new ErrorDisco('ocupado');
      try { t.abort(); } catch { /* terminó justo ahora */ }
      guardia = vigilar(1000, () => rendirse('ocupado')); // ni siquiera respondió a la cancelación
    });
    guardia = guardiaDeTurno();
    const enviar = (r = () => undefined) => {
      resultado = r;
      guardia.parar();
      if (modo === 'readonly') guardia = vigilar(LIMITES.leer, () => rendirse('ocupado'));
      else if (atendida) guardia = vigilar(LIMITES.confirmar, () => rendirse('sin-respuesta'));
      else guardia = vigilar(LIMITES.turno, () => rendirse('ocupado'));
      enviada = true;
      try { t.commit?.(); } catch { /* ya se había cancelado: onabort dirá por qué */ }
    };
    const turno = () => {
      if (atendida) return;
      atendida = true;
      guardia.parar();
      guardia = enviada ? vigilar(LIMITES.confirmar, () => rendirse('sin-respuesta')) : guardiaDeTurno();
    };
    const cancelar = (e) => { motivo = e; try { t.abort(); } catch { /* ya se había cancelado */ } };
    t.oncomplete = () => terminar(resolver, resultado());
    t.onabort = () => {
      if (motivo instanceof ErrorDisco) soltar(esta);
      terminar(rechazar, motivo ?? t.error ?? new Error('No se pudo guardar. Vuelve a intentar.'));
    };
    try { accion({ tienda: (nombre) => t.objectStore(nombre), avanza: () => guardia.avanza(), enviar, turno, cancelar }); } catch (e) { cancelar(e); }
  });
}

// Fallas de la conexión, no del contenido: con una conexión nueva suelen salir bien.
const DE_CONEXION = new Set(['InvalidStateError', 'UnknownError', 'AbortError', 'TransactionInactiveError']);

async function operar(tiendas, modo, accion) {
  try { return await transaccion(tiendas, modo, accion); } catch (e) {
    // «sin-respuesta» no se repite a ciegas: antes hay que mirar qué quedó escrito.
    if (!DE_CONEXION.has(e?.name) && e?.tipo !== 'ocupado') throw e;
    console.warn('Se reintenta con otra conexión:', e);
    conexion = null;
    return transaccion(tiendas, modo, accion);
  }
}

const leer = (nombre, pedir) => operar(nombre, 'readonly', ({ tienda, enviar }) => {
  const p = pedir(tienda(nombre));
  enviar(() => p.result);
});

export const leerTodas = () => leer('notas', (t) => t.getAll());
export const contarNotas = () => leer('notas', (t) => t.count());
export const leerArchivo = (id) => leer('archivos', (t) => t.get(id));
export const idsArchivos = () => leer('archivos', (t) => t.getAllKeys());
/** Las notas pedidas, en el mismo orden; undefined donde ya no exista. */
export const leerVarias = (ids) => operar('notas', 'readonly', ({ tienda, enviar }) => {
  const pedidos = ids.map((id) => tienda('notas').get(id));
  enviar(() => pedidos.map((p) => p.result));
});

/**
 * Escribe sin tener que leer antes: todo se envía en el mismo instante, así que termina aunque
 * Android congele la app en cuanto se levanta el dedo. Si el turno no llega a tiempo, podría
 * escribirse más tarde; por eso cada nota ya trae su id y repetirla no la duplica.
 */
const escritura = (tiendas, pedir) => operar(tiendas, 'readwrite', ({ tienda, avanza, enviar, turno }) => {
  pedir(tienda).forEach((p, i) => { p.onsuccess = i ? avanza : turno; });
  enviar();
});

/** Si el disco no confirmó, se mira con otra conexión si lo escrito está ahí. */
async function comprobar(escritas, operacion) {
  try { await operacion(); } catch (e) {
    if (e?.tipo !== 'sin-respuesta') throw e;
    const hay = await leerVarias(escritas().map((n) => n.id)).catch(() => { throw e; });
    if (!escritas().every((n, i) => JSON.stringify(hay[i]) === JSON.stringify(n))) throw e;
  }
}

/** Notas y archivos entran juntos o no entra ninguno. */
export const escribir = (notas, archivos = []) => comprobar(() => notas, () => escritura(
  // Sin archivos nuevos no se espera a que terminen de leerse las fotos de la pantalla.
  archivos.length ? ['notas', 'archivos'] : ['notas'],
  (tienda) => [...archivos.map((a) => tienda('archivos').put(a)), ...notas.map((n) => tienda('notas').put(n))],
));

/**
 * Lee cada nota del disco, calcula su cambio con `f(nota, id)` y la escribe, todo de una vez.
 * `f` devuelve la nota nueva, o null para dejarla como está. Entrega [{ antes, despues }],
 * solo de las que cambiaron.
 */
export async function cambiar(ids, f) {
  let hechos;
  await comprobar(() => hechos.map((h) => h.despues), () => operar(['notas'], 'readwrite', ({ tienda, avanza, enviar, turno, cancelar }) => {
    hechos = [];
    let faltan = ids.length;
    if (!faltan) enviar();
    ids.forEach((id) => {
      const p = tienda('notas').get(id);
      p.onsuccess = () => {
        turno();
        avanza();
        try {
          const despues = f(p.result, id);
          if (despues) { tienda('notas').put(despues); hechos.push({ antes: p.result, despues }); }
          if (--faltan === 0) enviar();
        } catch (e) { cancelar(e); }
      };
    });
  }));
  return hechos;
}

export const eliminar = (notas, archivos = []) => escritura(archivos.length ? ['notas', 'archivos'] : ['notas'],
  (tienda) => [...notas.map((id) => tienda('notas').delete(id)), ...archivos.map((id) => tienda('archivos').delete(id))]);
export const guardarArchivos = (archivos) => escritura(['archivos'], (tienda) => archivos.map((a) => tienda('archivos').put(a)));
export const eliminarArchivos = (ids) => escritura(['archivos'], (tienda) => ids.map((id) => tienda('archivos').delete(id)));
