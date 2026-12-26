// Dictar sin cortes: sigue escuchando hasta que se le pide parar.
//
// Lo que hace Chrome, y que aquí se resuelve:
// - En Android, hasta la versión 156 cierra la sesión con cada frase. Se abre otra enseguida.
//   Pedirle modo continuo a esas versiones repite palabras, así que no se les pide.
// - Desde la 157, y en el computador, el modo continuo funciona, pero la sesión igual se cierra
//   sola tras un silencio largo o un fallo. También se abre otra.
// - Al reabrir muy pronto, Android responde «sin permiso» o «sin micrófono» cuando en realidad
//   el reconocedor anterior no se ha soltado. Si ya había funcionado, se espera y se repite.
// - Si se corta a mitad de una frase, no llega la versión definitiva: vale lo último que se oyó.
//
// No toca la pantalla ni las notas, para poder probarlo entero sin micrófono.

const SILENCIO = 180000; // sin oír una palabra en tres minutos, se apaga: nadie quiere un micrófono olvidado
const FALLOS = 6; // cortes seguidos sin oír nada, si el micrófono ya había funcionado
const FALLOS_AL_EMPEZAR = 2; // si nunca abrió, no se hace esperar
const ABRIR = 8000; // lo que se espera a que el micrófono abra
const CERRAR = 2500; // lo que se espera la última frase al detener

/** ¿Este Chrome sabe seguir escuchando entre frases? */
export function sabeSeguir(agente) {
  if (!/Android/i.test(agente)) return true;
  return Number(/Chrome\/(\d+)/.exec(agente)?.[1] ?? 0) >= 157;
}

export const AVISOS = {
  permiso: 'El navegador no tiene permiso para usar el micrófono. Puedes darlo en los ajustes de la app, o usar el micrófono del teclado.',
  servicio: 'Este navegador no permite dictar aquí. Usa el micrófono del teclado.',
  idioma: 'Este navegador no reconoce español. Usa el micrófono del teclado.',
  internet: 'Sin internet no se puede dictar aquí. Usa el micrófono del teclado, o graba una nota de voz.',
  microfono: 'No se pudo usar el micrófono. Revisa que otra app no lo tenga ocupado.',
  cortes: 'El dictado se detuvo: el reconocimiento de voz se cortó varias veces seguidas. Lo que dijiste está en tu nota.',
  silencio: 'Dejé de escuchar: pasaron tres minutos en silencio.',
};

/**
 * Motor: la clase de reconocimiento del navegador. alTexto(frase): algo quedó dicho.
 * alParcial(texto): lo que se está oyendo ahora. alEstado: «abriendo», «escuchando» o «apagado».
 * alAviso(texto): por qué se detuvo solo. permiso(): «granted», «denied» o «prompt».
 */
export function crearDictado({
  Motor, continuo, alTexto, alParcial = () => {}, alEstado = () => {}, alAviso = () => {},
  permiso = async () => 'prompt', hayInternet = () => true, idioma = 'es-CO',
}) {
  let encendido = false; // la persona quiere que siga
  let sesion = null;
  let escucho = false; // en este dictado el micrófono ya abrió alguna vez
  let fallos = 0;
  let reloj; // para reabrir, o para vigilar que abra
  let relojSilencio;
  let alTerminar = [];

  const oyoAlgo = () => {
    fallos = 0;
    clearTimeout(relojSilencio);
    relojSilencio = setTimeout(() => apagar(AVISOS.silencio), SILENCIO);
  };

  function abrir() {
    const r = new Motor();
    const s = { r, parcial: '', entregadas: 0, error: null, cerrada: false };
    sesion = s;
    r.lang = idioma;
    r.continuous = continuo;
    r.interimResults = true;
    r.onaudiostart = () => {
      if (s.cerrada) return;
      escucho = true;
      clearTimeout(reloj);
      alEstado('escuchando');
    };
    r.onresult = (e) => {
      if (s.cerrada) return;
      const lista = [...e.results];
      // Cada frase definitiva se entrega una vez, por su puesto en la lista.
      for (; s.entregadas < lista.length && lista[s.entregadas].isFinal; s.entregadas++) entregar(lista[s.entregadas][0].transcript);
      s.parcial = lista.slice(s.entregadas).map((x) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
      alParcial(s.parcial);
      oyoAlgo();
    };
    r.onerror = (e) => { s.error = e.error; };
    r.onend = () => cerrar(s);
    clearTimeout(reloj);
    vigilarApertura(s);
    try { r.start(); } catch (e) { console.warn('Dictado:', e); s.error = 'audio-capture'; cerrar(s); }
  }

  /** Si el micrófono no abre, no se espera para siempre, salvo que Chrome esté preguntando por el permiso. */
  function vigilarApertura(s) {
    reloj = setTimeout(async () => {
      const preguntando = !escucho && await permiso().catch(() => '') === 'prompt';
      if (s.cerrada || !encendido) return;
      if (preguntando) { vigilarApertura(s); return; }
      const { r } = s;
      cerrar(s, 'audio-capture');
      r.abort();
    }, ABRIR);
  }

  function entregar(texto) {
    const t = texto.trim();
    if (t) alTexto(t);
  }

  function cerrar(s, error = s.error) {
    if (s.cerrada) return;
    s.cerrada = true;
    clearTimeout(reloj);
    if (s.parcial) entregar(s.parcial); // se cortó antes de confirmarla: vale lo que se oyó
    alParcial('');
    if (sesion === s) sesion = null;
    if (encendido) seguir(error).catch(console.error); else apagado();
  }

  /** Decide si se vuelve a escuchar. */
  async function seguir(error) {
    if (error === 'service-not-allowed') { apagar(AVISOS.servicio); return; }
    if (error === 'language-not-supported') { apagar(AVISOS.idioma); return; }
    if (error === 'network' && !hayInternet()) { apagar(AVISOS.internet); return; }
    if (error === 'not-allowed' && !escucho && await permiso().catch(() => 'prompt') !== 'granted') { apagar(AVISOS.permiso); return; }
    if (!encendido || sesion) return; // se detuvo mientras se preguntaba
    fallos += error && error !== 'no-speech' ? 1 : 0.25; // un silencio no es una falla, pero tampoco se insiste sin fin
    if (fallos > (escucho ? FALLOS : FALLOS_AL_EMPEZAR)) { apagar(escucho ? AVISOS.cortes : error === 'network' ? AVISOS.internet : AVISOS.microfono); return; }
    alEstado('abriendo');
    // Cada fallo seguido espera más: 0,2 segundos la primera vez, hasta 3.
    reloj = setTimeout(abrir, Math.min(3000, 200 * 2 ** Math.max(0, Math.floor(fallos) - 1)));
  }

  function apagado() {
    clearTimeout(reloj);
    clearTimeout(relojSilencio);
    alEstado('apagado');
    alTerminar.forEach((f) => f());
    alTerminar = [];
  }
  /** Se detiene solo, por una razón que se cuenta. */
  function apagar(aviso) {
    if (!encendido) return;
    encendido = false;
    const s = sesion;
    if (s) { s.r.abort(); cerrar(s); } else apagado();
    if (aviso) alAviso(aviso);
  }

  return {
    encendido: () => encendido,
    empezar() {
      if (encendido) return;
      encendido = true;
      escucho = false;
      alEstado('abriendo');
      oyoAlgo();
      // Si se acaba de detener, la sesión anterior puede seguir cerrándose.
      if (sesion) { const s = sesion; s.r.abort(); cerrar(s); } else abrir();
    },
    /** Deja de escuchar y espera la última frase. Se cumple cuando ya se entregó todo. */
    detener() {
      if (!encendido && !sesion) return Promise.resolve();
      encendido = false;
      const fin = new Promise((r) => { alTerminar.push(r); });
      const s = sesion;
      if (!s) apagado();
      else {
        clearTimeout(reloj);
        reloj = setTimeout(() => { s.r.abort(); cerrar(s); }, CERRAR);
        s.r.stop();
      }
      return fin;
    },
    /** Deja de escuchar ya mismo: la página se va a ocultar. Lo que iba a medias se entrega. */
    cortar() {
      if (!encendido && !sesion) return false;
      encendido = false;
      const s = sesion;
      if (s) { s.r.abort(); cerrar(s); } else apagado();
      return true;
    },
  };
}

// Lo que se dice para marcar el texto. Solo estas, que casi nadie dice con otro sentido.
const ORDENES = [[/\s*\bpunto y aparte\b\s*/gi, '.\n'], [/\s*\bpunto y seguido\b\s*/gi, '. '], [/\s*\b(?:nuevo párrafo|nueva línea)\b\s*/gi, '\n']];

/**
 * Pone lo dictado donde está el cursor, con sus espacios y su mayúscula, sin tocar lo que ya
 * estaba. Devuelve el texto y el cursor nuevos.
 */
export function ponerDictado(texto, cursor, dicho) {
  const antes = texto.slice(0, cursor);
  const despues = texto.slice(cursor);
  let t = ORDENES.reduce((x, [orden, signo]) => x.replace(orden, signo), dicho.trim());
  if (/^[.,;:!?]/.test(t)) t = t.replace(/^\.\n$/, '.\n'); // un signo va pegado a la palabra anterior
  else if (antes && !/\s$/.test(antes)) t = ` ${t}`;
  const empieza = !antes.trim() || /[.!?…]\s*$/.test(antes) || /\n\s*$/.test(antes);
  if (empieza) t = t.replace(/^(\s*[¿¡"«(]*)(\p{Ll})/u, (_, a, b) => a + b.toUpperCase());
  t = t.replace(/([.!?]\s+|\n\s*)(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());
  if (despues && !/^[\s.,;:!?)\]»"]/.test(despues) && !/\s$/.test(t)) t += ' ';
  return { texto: antes + t + despues, cursor: antes.length + t.length };
}
